import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from evidence_engine import (
    classify_claim_group,
    analyze_source_independence,
    evaluate_evolution,
    haversine_meters,
)
from main import app


def test_1_two_independent_compatible_supported():
    reports = {
        "R1": {"id": "R1", "source_id": "C1", "source_type": "eyewitness", "timestamp": "2026-12-26T20:00:00"},
        "R2": {"id": "R2", "source_id": "C2", "source_type": "eyewitness", "timestamp": "2026-12-26T20:00:30"},
    }
    ind = {"R1": "Independent", "R2": "Independent"}
    claims = [
        {"id": "C1", "report_id": "R1", "normalized_value": "truck", "original_value": "truck", "confidence": 0.9},
        {"id": "C2", "report_id": "R2", "normalized_value": "truck", "original_value": "lorry", "confidence": 0.88},
    ]
    res = classify_claim_group(claims, reports, ind)
    assert res["evidence_status"] == "Supported"


def test_2_two_independent_conflicting_high_conf_disputed():
    reports = {
        "R1": {"id": "R1", "source_id": "C1", "source_type": "eyewitness", "timestamp": "2026-12-26T20:00:00"},
        "R2": {"id": "R2", "source_id": "C2", "source_type": "stopped_witness", "timestamp": "2026-12-26T20:01:00"},
    }
    ind = {"R1": "Independent", "R2": "Independent"}
    claims = [
        {"id": "C1", "report_id": "R1", "normalized_value": "truck", "original_value": "truck", "confidence": 0.92},
        {"id": "C2", "report_id": "R2", "normalized_value": "bus", "original_value": "bus", "confidence": 0.91},
    ]
    res = classify_claim_group(claims, reports, ind)
    assert res["evidence_status"] == "Disputed"


def test_3_single_source_unverified():
    reports = {"R1": {"id": "R1", "source_id": "C1", "source_type": "eyewitness"}}
    ind = {"R1": "Independent"}
    claims = [{"id": "C1", "report_id": "R1", "normalized_value": "engine_smoke", "original_value": "smoke", "confidence": 0.93}]
    res = classify_claim_group(claims, reports, ind)
    assert res["evidence_status"] == "Unverified"


def test_4_and_12_conflicting_injury_with_low_conf_unverified_and_preserved():
    reports = {
        "R3": {"id": "R3", "source_id": "C3", "source_type": "passing_motorist"},
        "R7": {"id": "R7", "source_id": "C7", "source_type": "passing_motorist"},
    }
    ind = {"R3": "Independent", "R7": "Independent"}
    claims = [
        {"id": "C3", "report_id": "R3", "normalized_value": "2", "original_value": "2 injured", "confidence": 0.89},
        {"id": "C7", "report_id": "R7", "normalized_value": "5", "original_value": "5 injured", "confidence": 0.42},
    ]
    res = classify_claim_group(claims, reports, ind)
    assert res["evidence_status"] == "Unverified"
    preserved_vals = [p["normalized_value"] for p in res["preserved_values"]]
    assert "2" in preserved_vals and "5" in preserved_vals


def test_5_responder_confirmed():
    reports = {
        "R1": {"id": "R1", "source_id": "C1", "source_type": "eyewitness"},
        "RESP1": {"id": "RESP1", "source_id": "RESPONDER_01", "source_type": "authorized_responder"},
    }
    ind = {"R1": "Independent", "RESP1": "Independent"}
    claims = [
        {"id": "C1", "report_id": "R1", "normalized_value": "truck", "original_value": "truck", "confidence": 0.9},
        {"id": "C2", "report_id": "RESP1", "normalized_value": "bus", "original_value": "bus", "confidence": 1.0},
    ]
    res = classify_claim_group(claims, reports, ind)
    assert res["evidence_status"] == "Responder-confirmed"
    assert len(res["preserved_values"]) == 2


def test_6_forwarded_report_dependent():
    r1 = {"id": "R1", "source_id": "C1", "source_type": "eyewitness", "original_text": "Crash at toll"}
    r5 = {"id": "R5", "source_id": "M5", "source_type": "secondary_source", "forwarded_from": "R1", "original_text": "FWD: Crash at toll"}
    status, rel, _, _ = analyze_source_independence(r5, [r1, r5])
    assert status == "Dependent"
    assert rel == "explicit_forward"


def test_7_unknown_provenance():
    r = {"id": "R99", "source_id": "U1", "source_type": "unknown", "original_text": "Some crash"}
    status, _, _, _ = analyze_source_independence(r, [r])
    assert status == "Unknown"


def test_8_similar_text_alone_not_proven_dependent():
    r1 = {"id": "R1", "source_id": "C1", "source_type": "eyewitness", "original_text": "Major truck crash 400m past toll plaza northbound"}
    r2 = {"id": "R2", "source_id": "C2", "source_type": "eyewitness", "original_text": "Major truck crash 400m past toll plaza northbound"}
    status, rel, sim, _ = analyze_source_independence(r2, [r1, r2])
    assert status == "Unknown"
    assert rel == "possible_dependency_high_similarity"
    assert sim >= 0.85


def test_9_smoke_after_no_fire_escalated():
    reports = {
        "R1": {"id": "R1", "source_type": "eyewitness", "timestamp": "2026-12-26T20:00:00"},
        "R8": {"id": "R8", "source_type": "eyewitness", "timestamp": "2026-12-26T20:03:10"},
    }
    claims = [
        {"id": "C1", "report_id": "R1", "normalized_value": "no_fire"},
        {"id": "C2", "report_id": "R8", "normalized_value": "engine_smoke"},
    ]
    assert evaluate_evolution("fire_smoke_risk", claims, reports) == "Escalated"


def test_10_missing_updates_never_resolve():
    reports = {"R8": {"id": "R8", "source_type": "eyewitness", "timestamp": "2026-12-26T20:03:10"}}
    claims = [{"id": "C2", "report_id": "R8", "normalized_value": "engine_smoke"}]
    assert evaluate_evolution("fire_smoke_risk", claims, reports) != "Resolved"


def test_11_to_14_full_15_report_demo_integration():
    client = TestClient(app)
    res = client.post("/api/demo/load")
    assert res.status_code == 200
    assert res.json()["loaded"] == 15

    summary = client.get("/api/dashboard/summary").json()
    assert summary["total_reports"] == 15
    assert summary["active_incidents"] == 2
    assert summary["flagged_spam"] == 2
    assert summary["awaiting_audio_verification"] == 2

    incidents = client.get("/api/incidents").json()
    assert len(incidents) == 2
    inc1 = next(i for i in incidents if i["report_count"] == 9)
    inc2 = next(i for i in incidents if i["report_count"] == 2)
    assert inc1["id"] != inc2["id"]

    detail1 = client.get(f"/api/incidents/{inc1['id']}").json()
    by_cat = {c["category"]: c for c in detail1["claim_summaries"]}
    assert by_cat["location_direction"]["evidence_status"] == "Supported"
    assert by_cat["vehicle_type"]["evidence_status"] == "Disputed"
    assert by_cat["trapped_persons"]["evidence_status"] == "Supported"
    assert by_cat["injury_count"]["evidence_status"] == "Unverified"
    assert by_cat["fire_smoke_risk"]["evolution_state"] == "Escalated"
    assert by_cat["fire_smoke_risk"]["evidence_status"] == "Unverified"

    # Human advisory approval
    adv_id = detail1["advisories"][0]["id"]
    dec = client.post(
        f"/api/advisories/{adv_id}/decision",
        json={"decision": "approved", "approved_by": "DISPATCHER_01", "decision_note": "Dispatching ambulance"},
    )
    assert dec.status_code == 200
    assert dec.json()["approval_status"] == "approved"

    # Responder confirmation preserves history
    conf = client.post(
        f"/api/incidents/{inc1['id']}/responder-confirm",
        json={"responder_id": "RESP_01", "category": "vehicle_type", "confirmed_value": "bus", "note": "Confirmed passenger bus"},
    )
    assert conf.status_code == 200
    detail1_after = client.get(f"/api/incidents/{inc1['id']}").json()
    by_cat_after = {c["category"]: c for c in detail1_after["claim_summaries"]}
    assert by_cat_after["vehicle_type"]["evidence_status"] == "Responder-confirmed"
    assert len(detail1_after["audit_events"]) > len(detail1["audit_events"])
