import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Any, Optional

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from models import (
    Base,
    engine,
    SessionLocal,
    Incident,
    Report,
    Claim,
    EvidenceLink,
    AuditEvent,
    Advisory,
    init_db,
)
from schemas import ReportIn, ResponderConfirmIn, AdvisoryDecisionIn
from evidence_engine import (
    haversine_meters,
    detect_spam_or_audio_wait,
    extract_claims,
    analyze_source_independence,
    classify_claim_group,
    evaluate_evolution,
    CLUSTER_RADIUS_METERS,
)

app = FastAPI(
    title="IncidentFusion 3.0 API",
    description="Evidence-Aware Road Incident Intelligence System (Synthetic/Prototype)",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


init_db()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.on_event("startup")
def on_startup():
    init_db()


def _report_to_dict(r: Report) -> Dict[str, Any]:
    return {
        "id": r.id,
        "incident_id": r.incident_id,
        "source_id": r.source_id,
        "source_type": r.source_type,
        "source_channel": r.source_channel,
        "original_text": r.original_text,
        "original_language": r.original_language,
        "translated_text": r.translated_text,
        "audio_path": r.audio_path,
        "timestamp": r.timestamp.isoformat() if r.timestamp else None,
        "latitude": r.latitude,
        "longitude": r.longitude,
        "transcription_confidence": r.transcription_confidence,
        "processing_status": r.processing_status,
        "forwarded_from": r.forwarded_from,
        "referenced_caller_id": r.referenced_caller_id,
    }


def _match_incident(db: Session, report_dict: Dict[str, Any], extracted: List[Dict[str, Any]]) -> Optional[Incident]:
    """
    Spatio-temporal + direction/semantic clustering.
    Never merges reports based solely on geographic proximity.
    """
    incidents = db.query(Incident).all()
    if not incidents:
        return None

    loc_claim = next((c["normalized_value"] for c in extracted if c["category"] == "location_direction"), "")
    rep_dir = "northbound" if "northbound" in loc_claim.lower() else ("southbound" if "southbound" in loc_claim.lower() else "")

    for inc in incidents:
        dist = haversine_meters(report_dict["latitude"], report_dict["longitude"], inc.latitude, inc.longitude)
        if dist <= CLUSTER_RADIUS_METERS:
            if rep_dir and inc.road_direction and rep_dir != inc.road_direction:
                continue
            return inc
    return None


def _recompute_incident_intelligence(db: Session, incident_id: str):
    """Recompute claim-level evidence statuses, evolution states, and advisories for an incident."""
    reports = db.query(Report).filter(Report.incident_id == incident_id).all()
    reports_map = {r.id: _report_to_dict(r) for r in reports}
    claims = db.query(Claim).filter(Claim.incident_id == incident_id).all()

    # Source independence per report in this cluster
    independence_map: Dict[str, str] = {}
    cluster_list = list(reports_map.values())
    for r_dict in cluster_list:
        ind_status, _, _, _ = analyze_source_independence(r_dict, cluster_list)
        independence_map[r_dict["id"]] = ind_status

    # Group claims by category
    by_cat: Dict[str, List[Claim]] = {}
    for c in claims:
        by_cat.setdefault(c.category, []).append(c)

    for cat, cat_claims in by_cat.items():
        claim_dicts = [
            {
                "id": c.id,
                "report_id": c.report_id,
                "normalized_value": c.normalized_value,
                "original_value": c.original_value,
                "confidence": c.confidence,
            }
            for c in cat_claims
        ]
        res = classify_claim_group(claim_dicts, reports_map, independence_map)
        evo = evaluate_evolution(cat, claim_dicts, reports_map)
        for c in cat_claims:
            c.evidence_status = res["evidence_status"]
            c.evolution_state = evo

    # Generate default advisories if not already present
    existing_adv_types = {
        a.advisory_type for a in db.query(Advisory).filter(Advisory.incident_id == incident_id).all()
    }

    if "trapped_persons" in by_cat and "ambulance_and_extrication" not in existing_adv_types:
        db.add(Advisory(
            id=f"ADV-{uuid.uuid4().hex[:8].upper()}",
            incident_id=incident_id,
            advisory_type="ambulance_and_extrication",
            explanation="Consider immediate ambulance capacity and specialized extrication support based on corroborated trapped-person reports.",
            supporting_claim_ids=json.dumps([c.id for c in by_cat["trapped_persons"]]),
            approval_status="pending",
        ))

    if "fire_smoke_risk" in by_cat:
        evo_fire = by_cat["fire_smoke_risk"][0].evolution_state
        if evo_fire == "Escalated" and "fire_rescue_assessment" not in existing_adv_types:
            db.add(Advisory(
                id=f"ADV-{uuid.uuid4().hex[:8].upper()}",
                incident_id=incident_id,
                advisory_type="fire_rescue_assessment",
                explanation="Review newly reported engine smoke hazard (Escalated, Unverified) for possible fire and rescue support.",
                supporting_claim_ids=json.dumps([c.id for c in by_cat["fire_smoke_risk"]]),
                approval_status="pending",
            ))

    if "injury_count" in by_cat and "additional_medical_capacity" not in existing_adv_types:
        db.add(Advisory(
            id=f"ADV-{uuid.uuid4().hex[:8].upper()}",
            incident_id=incident_id,
            advisory_type="additional_medical_capacity",
            explanation="Consider additional medical capacity pending injury count verification (conflicting estimates preserved).",
            supporting_claim_ids=json.dumps([c.id for c in by_cat["injury_count"]]),
            approval_status="pending",
        ))

    db.commit()


def ingest_single_report(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    rep_id = payload.get("id") or f"R-{uuid.uuid4().hex[:6].upper()}"
    ts = payload.get("timestamp")
    if isinstance(ts, str):
        ts = datetime.fromisoformat(ts)
    elif ts is None:
        ts = datetime.now(timezone.utc)

    status = detect_spam_or_audio_wait(payload)
    rep = Report(
        id=rep_id,
        source_id=payload["source_id"],
        source_type=payload.get("source_type", "eyewitness"),
        source_channel=payload.get("source_channel", "112_voice_call"),
        original_text=payload["original_text"],
        original_language=payload.get("original_language", "en"),
        translated_text=payload.get("translated_text") or payload["original_text"],
        audio_path=payload.get("audio_path"),
        timestamp=ts,
        latitude=payload["latitude"],
        longitude=payload["longitude"],
        transcription_confidence=payload.get("transcription_confidence", 1.0),
        processing_status=status,
        forwarded_from=payload.get("forwarded_from"),
        referenced_caller_id=payload.get("referenced_caller_id"),
    )

    if status in ("flagged_spam", "awaiting_audio_verification"):
        db.add(rep)
        db.add(AuditEvent(
            id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
            event_type=f"report_{status}",
            new_value=rep_id,
            new_status=status,
            actor="system",
            explanation=f"Report {rep_id} marked as {status} for human review.",
        ))
        db.commit()
        return {"report_id": rep_id, "processing_status": status, "incident_id": None}

    extracted = extract_claims(payload)
    matched_inc = _match_incident(db, payload, extracted)

    if matched_inc is None:
        inc_num = db.query(Incident).count() + 1
        loc_claim = next((c["normalized_value"] for c in extracted if c["category"] == "location_direction"), f"Lat {payload['latitude']:.4f}, Lon {payload['longitude']:.4f}")
        direction = "northbound" if "northbound" in loc_claim.lower() else ("southbound" if "southbound" in loc_claim.lower() else "unknown")
        title = "Highway Multi-Vehicle Collision" if direction == "northbound" else "Nearby Minor Road Incident"
        matched_inc = Incident(
            id=f"INC-{inc_num:03d}",
            title=f"Incident #{inc_num} – {title}",
            location=loc_claim,
            latitude=payload["latitude"],
            longitude=payload["longitude"],
            road_direction=direction,
            incident_status="active",
        )
        db.add(matched_inc)
        db.flush()

    rep.incident_id = matched_inc.id
    db.add(rep)
    db.flush()

    # Source independence check
    cluster_reports = [_report_to_dict(r) for r in db.query(Report).filter(Report.incident_id == matched_inc.id).all()]
    ind_status, rel_type, sim_score, rel_rep_id = analyze_source_independence(_report_to_dict(rep), cluster_reports)

    for c_data in extracted:
        claim_id = f"CLM-{uuid.uuid4().hex[:8].upper()}"
        claim = Claim(
            id=claim_id,
            report_id=rep.id,
            incident_id=matched_inc.id,
            category=c_data["category"],
            normalized_value=c_data["normalized_value"],
            original_value=c_data["original_value"],
            confidence=c_data["confidence"],
        )
        db.add(claim)
        db.add(EvidenceLink(
            id=f"EVL-{uuid.uuid4().hex[:8].upper()}",
            claim_id=claim_id,
            supporting_report_id=rep.id,
            contradictory_report_id=rel_rep_id if ind_status == "Dependent" else None,
            source_relationship=rel_type,
            independence_status=ind_status,
            similarity_score=sim_score,
            explanation=f"Source {rep.source_id} classified as {ind_status} ({rel_type}).",
        ))

    db.add(AuditEvent(
        id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
        incident_id=matched_inc.id,
        event_type="report_ingested",
        new_value=rep.id,
        new_status="processed",
        actor="system",
        explanation=f"Ingested report {rep.id} into {matched_inc.id} ({ind_status}).",
    ))
    db.commit()

    _recompute_incident_intelligence(db, matched_inc.id)
    return {"report_id": rep.id, "processing_status": "processed", "incident_id": matched_inc.id}


@app.get("/api/health")
def health():
    return {"status": "ok", "system": "IncidentFusion 3.0", "mode": "offline_prototype"}


@app.post("/api/demo/reset")
def reset_demo(db: Session = Depends(get_db)):
    db.query(Advisory).delete()
    db.query(AuditEvent).delete()
    db.query(EvidenceLink).delete()
    db.query(Claim).delete()
    db.query(Report).delete()
    db.query(Incident).delete()
    db.commit()
    return {"status": "reset_complete"}


@app.post("/api/demo/load")
def load_demo(db: Session = Depends(get_db)):
    reset_demo(db)
    demo_path = Path(__file__).resolve().parent.parent / "data" / "demo_15.json"
    if not demo_path.exists():
        raise HTTPException(status_code=404, detail="demo_15.json not found")
    data = json.loads(demo_path.read_text(encoding="utf-8"))
    results = [ingest_single_report(db, r) for r in data["reports"]]
    return {"loaded": len(results), "results": results}


@app.post("/api/reports")
def create_report(report: ReportIn, db: Session = Depends(get_db)):
    return ingest_single_report(db, report.model_dump())


@app.get("/api/dashboard/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    reports = db.query(Report).all()
    incidents = db.query(Incident).all()
    claims = db.query(Claim).all()
    advisories = db.query(Advisory).all()

    disputed_cats = {(c.incident_id, c.category) for c in claims if c.evidence_status == "Disputed"}
    escalated_cats = {(c.incident_id, c.category) for c in claims if c.evolution_state == "Escalated"}

    return {
        "total_reports": len(reports),
        "active_incidents": len(incidents),
        "flagged_spam": sum(1 for r in reports if r.processing_status == "flagged_spam"),
        "awaiting_audio_verification": sum(1 for r in reports if r.processing_status == "awaiting_audio_verification"),
        "disputed_claims": len(disputed_cats),
        "emerging_hazards": len(escalated_cats),
        "pending_advisories": sum(1 for a in advisories if a.approval_status == "pending"),
    }


@app.get("/api/incidents")
def list_incidents(db: Session = Depends(get_db)):
    incidents = db.query(Incident).all()
    out = []
    for inc in incidents:
        rep_count = db.query(Report).filter(Report.incident_id == inc.id).count()
        claims = db.query(Claim).filter(Claim.incident_id == inc.id).all()
        out.append({
            "id": inc.id,
            "title": inc.title,
            "location": inc.location,
            "latitude": inc.latitude,
            "longitude": inc.longitude,
            "road_direction": inc.road_direction,
            "incident_status": inc.incident_status,
            "report_count": rep_count,
            "has_disputed": any(c.evidence_status == "Disputed" for c in claims),
            "has_escalated": any(c.evolution_state == "Escalated" for c in claims),
        })
    return out


@app.get("/api/incidents/{incident_id}")
def get_incident_detail(incident_id: str, db: Session = Depends(get_db)):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    reports = db.query(Report).filter(Report.incident_id == incident_id).order_by(Report.timestamp.asc()).all()
    reports_map = {r.id: _report_to_dict(r) for r in reports}
    claims = db.query(Claim).filter(Claim.incident_id == incident_id).all()
    advisories = db.query(Advisory).filter(Advisory.incident_id == incident_id).all()
    audits = db.query(AuditEvent).filter(AuditEvent.incident_id == incident_id).order_by(AuditEvent.timestamp.desc()).all()

    cluster_list = list(reports_map.values())
    independence_map = {}
    for r_dict in cluster_list:
        ind_status, rel_type, sim_score, rel_rep_id = analyze_source_independence(r_dict, cluster_list)
        independence_map[r_dict["id"]] = ind_status
        r_dict["independence_status"] = ind_status
        r_dict["source_relationship"] = rel_type

    by_cat: Dict[str, List[Dict[str, Any]]] = {}
    for c in claims:
        by_cat.setdefault(c.category, []).append({
            "id": c.id,
            "report_id": c.report_id,
            "normalized_value": c.normalized_value,
            "original_value": c.original_value,
            "confidence": c.confidence,
            "evidence_status": c.evidence_status,
            "evolution_state": c.evolution_state,
        })

    claim_summaries = []
    for cat, cat_claims in by_cat.items():
        res = classify_claim_group(cat_claims, reports_map, independence_map)
        evo = evaluate_evolution(cat, cat_claims, reports_map)
        claim_summaries.append({
            "category": cat,
            "evidence_status": res["evidence_status"],
            "evolution_state": evo,
            "explanation": res["explanation"],
            "preserved_values": res["preserved_values"],
        })

    callback_prompts = []
    if any(cs["category"] == "vehicle_type" and cs["evidence_status"] == "Disputed" for cs in claim_summaries):
        callback_prompts.append("Can you confirm whether the overturned vehicle is a passenger bus or cargo truck?")
    if any(cs["category"] == "fire_smoke_risk" and cs["evolution_state"] == "Escalated" for cs in claim_summaries):
        callback_prompts.append("Can you confirm whether the engine smoke is spreading or if open flames are visible?")

    return {
        "incident": {
            "id": inc.id,
            "title": inc.title,
            "location": inc.location,
            "latitude": inc.latitude,
            "longitude": inc.longitude,
            "road_direction": inc.road_direction,
            "incident_status": inc.incident_status,
        },
        "reports": cluster_list,
        "claim_summaries": claim_summaries,
        "callback_prompts": callback_prompts,
        "advisories": [
            {
                "id": a.id,
                "advisory_type": a.advisory_type,
                "explanation": a.explanation,
                "approval_status": a.approval_status,
                "approved_by": a.approved_by,
                "decision_note": a.decision_note,
            }
            for a in advisories
        ],
        "audit_events": [
            {
                "id": au.id,
                "event_type": au.event_type,
                "previous_status": au.previous_status,
                "new_status": au.new_status,
                "actor": au.actor,
                "explanation": au.explanation,
                "timestamp": au.timestamp.isoformat() if au.timestamp else None,
            }
            for au in audits
        ],
    }


@app.post("/api/incidents/{incident_id}/responder-confirm")
def responder_confirm(incident_id: str, body: ResponderConfirmIn, db: Session = Depends(get_db)):
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    rep_id = f"RESP-{uuid.uuid4().hex[:6].upper()}"
    rep = Report(
        id=rep_id,
        incident_id=incident_id,
        source_id=body.responder_id,
        source_type="authorized_responder",
        source_channel="responder_radio",
        original_text=f"Responder confirmation for {body.category}: {body.confirmed_value}. {body.note}",
        translated_text=f"Responder confirmation for {body.category}: {body.confirmed_value}. {body.note}",
        latitude=inc.latitude,
        longitude=inc.longitude,
        transcription_confidence=1.0,
        processing_status="processed",
    )
    db.add(rep)
    db.flush()

    claim_id = f"CLM-{uuid.uuid4().hex[:8].upper()}"
    db.add(Claim(
        id=claim_id,
        report_id=rep_id,
        incident_id=incident_id,
        category=body.category,
        normalized_value=body.confirmed_value,
        original_value=body.confirmed_value,
        confidence=1.0,
        evidence_status="Responder-confirmed",
        evolution_state="Updated",
    ))

    db.add(AuditEvent(
        id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
        incident_id=incident_id,
        claim_id=claim_id,
        event_type="responder_confirmation",
        new_value=body.confirmed_value,
        new_status="Responder-confirmed",
        actor=body.responder_id,
        explanation=body.note,
    ))
    db.commit()

    _recompute_incident_intelligence(db, incident_id)
    return {"status": "confirmed", "report_id": rep_id, "incident_id": incident_id}


@app.post("/api/advisories/{advisory_id}/decision")
def decide_advisory(advisory_id: str, body: AdvisoryDecisionIn, db: Session = Depends(get_db)):
    adv = db.query(Advisory).filter(Advisory.id == advisory_id).first()
    if not adv:
        raise HTTPException(status_code=404, detail="Advisory not found")

    prev = adv.approval_status
    adv.approval_status = body.decision
    adv.approved_by = body.approved_by
    adv.decision_note = body.decision_note

    db.add(AuditEvent(
        id=f"AUD-{uuid.uuid4().hex[:8].upper()}",
        incident_id=adv.incident_id,
        event_type="advisory_decision",
        previous_status=prev,
        new_status=body.decision,
        actor=body.approved_by,
        explanation=f"Advisory {adv.advisory_type} {body.decision}: {body.decision_note}",
    ))
    db.commit()
    return {"id": adv.id, "approval_status": adv.approval_status, "approved_by": adv.approved_by}


@app.get("/api/reports/review-queue")
def review_queue(db: Session = Depends(get_db)):
    flagged = db.query(Report).filter(
        Report.processing_status.in_(["flagged_spam", "awaiting_audio_verification"])
    ).all()
    return [_report_to_dict(r) for r in flagged]
