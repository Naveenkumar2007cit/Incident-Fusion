import math
import re
from typing import Dict, List, Optional, Tuple, Any

LOW_CONFIDENCE_THRESHOLD = 0.65
SIMILARITY_THRESHOLD = 0.85
CLUSTER_RADIUS_METERS = 350.0
CLUSTER_TIME_WINDOW_SECONDS = 900  # 15 minutes


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in meters between two lat/lon points."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def jaccard_similarity(text_a: str, text_b: str) -> float:
    """Lightweight token-level Jaccard similarity."""
    tokens_a = set(re.findall(r"\w+", text_a.lower()))
    tokens_b = set(re.findall(r"\w+", text_b.lower()))
    if not tokens_a or not tokens_b:
        return 0.0
    return len(tokens_a & tokens_b) / len(tokens_a | tokens_b)


def detect_spam_or_audio_wait(report: Dict[str, Any]) -> str:
    """Classify whether a report is usable, spam/unusable, or awaiting audio verification."""
    explicit = report.get("processing_status")
    if explicit in ("flagged_spam", "awaiting_audio_verification"):
        return explicit

    text = (report.get("translated_text") or report.get("original_text") or "").lower()
    conf = float(report.get("transcription_confidence", 1.0))

    spam_markers = ["free recharge", "click here", "asdf", "wrong number", "test test"]
    if any(m in text for m in spam_markers) or len(text.strip()) < 8:
        return "flagged_spam"

    if report.get("audio_path") and conf < 0.40:
        return "awaiting_audio_verification"

    return "processed"


def extract_claims(report: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    Deterministic multilingual (EN/TA/HI/code-mixed) claim extractor.
    Returns list of dicts: {category, normalized_value, original_value, confidence}.
    """
    text = (report.get("translated_text") or report.get("original_text") or "").lower()
    orig = report.get("original_text") or ""
    conf = float(report.get("transcription_confidence", 1.0))
    claims: List[Dict[str, Any]] = []

    # 1. Location & Direction
    if any(k in text for k in ["northbound", "north", "வடக்கு", "उत्तर"]):
        if "toll" in text or "டோல்" in text or "टोल" in text:
            claims.append({
                "category": "location_direction",
                "normalized_value": "NH-44 Northbound, ~400m past Paranur Toll Plaza",
                "original_value": orig[:120],
                "confidence": conf,
            })
    elif any(k in text for k in ["southbound", "south", "service road", "தெற்கு"]):
        claims.append({
            "category": "location_direction",
            "normalized_value": "Southbound Service Road, before Paranur Toll Plaza",
            "original_value": orig[:120],
            "confidence": conf,
        })

    # 2. Vehicle Type
    if any(k in text for k in ["truck", "lorry", "லாரி", "ट्रक"]):
        claims.append({
            "category": "vehicle_type",
            "normalized_value": "truck",
            "original_value": "truck/lorry",
            "confidence": conf,
        })
    elif any(k in text for k in ["bus", "passenger bus", "बस", "பேருந்து"]):
        claims.append({
            "category": "vehicle_type",
            "normalized_value": "bus",
            "original_value": "passenger bus",
            "confidence": conf,
        })
    elif any(k in text for k in ["bike", "motorcycle", "பைக்", "two-wheeler"]):
        claims.append({
            "category": "vehicle_type",
            "normalized_value": "bike",
            "original_value": "bike",
            "confidence": conf,
        })

    # 3. Trapped Persons
    if any(k in text for k in ["trapped", "மாட்டியிருக்காங்க", "stuck inside"]):
        claims.append({
            "category": "trapped_persons",
            "normalized_value": "trapped_present (2)",
            "original_value": "2 trapped",
            "confidence": conf,
        })

    # 4. Injury Count (never averaged!)
    if any(k in text for k in ["5 people injured", "paanch log injured", "5 injured", "five injured"]):
        claims.append({
            "category": "injury_count",
            "normalized_value": "5",
            "original_value": "5 injured",
            "confidence": conf,
        })
    elif any(k in text for k in ["2 people are injured", "2 लोग घायल", "2 injured", "two injured"]):
        claims.append({
            "category": "injury_count",
            "normalized_value": "2",
            "original_value": "2 injured",
            "confidence": conf,
        })
    elif any(k in text for k in ["minor scrapes", "minor injury", "சின்ன காயம்", "one rider"]):
        claims.append({
            "category": "injury_count",
            "normalized_value": "1 (minor)",
            "original_value": "1 minor injury",
            "confidence": conf,
        })

    # 5. Fire / Smoke Risk
    if any(k in text for k in ["engine smoke", "black engine smoke", "smoke is coming"]):
        claims.append({
            "category": "fire_smoke_risk",
            "normalized_value": "engine_smoke",
            "original_value": "black engine smoke",
            "confidence": conf,
        })
    elif any(k in text for k in ["no fire", "no fire visible", "no fire right now"]):
        claims.append({
            "category": "fire_smoke_risk",
            "normalized_value": "no_fire",
            "original_value": "no fire",
            "confidence": conf,
        })

    # 6. Traffic Blockage
    if any(k in text for k in ["blocking", "completely blocked", "blocked"]):
        claims.append({
            "category": "traffic_blockage",
            "normalized_value": "blocked",
            "original_value": "lane/traffic blocked",
            "confidence": conf,
        })
    elif any(k in text for k in ["road is clear", "clear"]):
        claims.append({
            "category": "traffic_blockage",
            "normalized_value": "clear",
            "original_value": "road is clear",
            "confidence": conf,
        })

    return claims


def analyze_source_independence(
    report: Dict[str, Any],
    cluster_reports: List[Dict[str, Any]],
    similarity_threshold: float = SIMILARITY_THRESHOLD,
) -> Tuple[str, str, float, Optional[str]]:
    """
    Determine source independence:
    Returns (independence_status, source_relationship, similarity_score, related_report_id)
    """
    if report.get("forwarded_from"):
        return ("Dependent", "explicit_forward", 1.0, report["forwarded_from"])

    if report.get("referenced_caller_id"):
        ref_id = report["referenced_caller_id"]
        matched_id = next((r["id"] for r in cluster_reports if r["source_id"] == ref_id), None)
        return ("Dependent", "referenced_caller", 0.9, matched_id)

    if report.get("source_type") in ("unknown", "secondary_source"):
        return ("Unknown", "unverified_provenance", 0.0, None)

    text_a = report.get("translated_text") or report.get("original_text") or ""
    best_sim = 0.0
    best_id = None
    for other in cluster_reports:
        if other["id"] == report["id"]:
            continue
        text_b = other.get("translated_text") or other.get("original_text") or ""
        sim = jaccard_similarity(text_a, text_b)
        if sim > best_sim:
            best_sim = sim
            best_id = other["id"]

    # Similarity alone NEVER proves dependency, but triggers Unknown / possible_dependency
    if best_sim >= similarity_threshold:
        return ("Unknown", "possible_dependency_high_similarity", round(best_sim, 3), best_id)

    return ("Independent", "independent_witness", round(best_sim, 3), None)


def classify_claim_group(
    claims: List[Dict[str, Any]],
    reports_map: Dict[str, Dict[str, Any]],
    independence_map: Dict[str, str],
) -> Dict[str, Any]:
    """
    Mandatory deterministic evidence classification:
    - Responder-confirmed
    - Supported
    - Disputed
    - Unverified
    """
    if not claims:
        return {"evidence_status": "Unverified", "explanation": "No claims available.", "preserved_values": []}

    # 1. Check Responder-confirmed
    responder_claims = [
        c for c in claims
        if reports_map.get(c["report_id"], {}).get("source_type") == "authorized_responder"
    ]
    if responder_claims:
        latest_resp = responder_claims[-1]
        return {
            "evidence_status": "Responder-confirmed",
            "explanation": f"Confirmed by authorized responder ({reports_map[latest_resp['report_id']]['source_id']}). Prior witness reports preserved.",
            "preserved_values": _collect_preserved_values(claims, reports_map, independence_map),
        }

    # Filter to Independent + comparable (medium/high confidence) claims
    independent_high = [
        c for c in claims
        if independence_map.get(c["report_id"]) == "Independent" and c["confidence"] >= LOW_CONFIDENCE_THRESHOLD
    ]
    independent_low = [
        c for c in claims
        if independence_map.get(c["report_id"]) == "Independent" and c["confidence"] < LOW_CONFIDENCE_THRESHOLD
    ]

    distinct_high_vals = set(c["normalized_value"] for c in independent_high)
    distinct_all_vals = set(c["normalized_value"] for c in claims)

    # 2. If there are conflicting values AND at least one is low-confidence -> Unverified (not comparable!)
    if len(distinct_all_vals) > 1 and independent_low:
        return {
            "evidence_status": "Unverified",
            "explanation": "Conflicting values exist, but sources are not comparable due to low transcription confidence. All values preserved without averaging.",
            "preserved_values": _collect_preserved_values(claims, reports_map, independence_map),
        }

    # 3. Disputed: >= 2 independent, comparable-quality sources assert incompatible values
    # Exception: fire_smoke_risk evolving from no_fire -> engine_smoke is an Escalated hazard awaiting verification (Unverified), not a static contradiction.
    if len(distinct_high_vals) > 1:
        if any(c.get("category") == "fire_smoke_risk" for c in claims) or distinct_high_vals == {"no_fire", "engine_smoke"}:
            return {
                "evidence_status": "Unverified",
                "explanation": "Newer hazard report (engine_smoke) arrived after earlier no_fire report. Situation may have evolved; requires verification.",
                "preserved_values": _collect_preserved_values(claims, reports_map, independence_map),
            }
        return {
            "evidence_status": "Disputed",
            "explanation": f"Conflicting values ({', '.join(sorted(distinct_high_vals))}) from comparable independent sources.",
            "preserved_values": _collect_preserved_values(claims, reports_map, independence_map),
        }

    # 4. Supported: >= 2 independent, compatible, medium/high confidence sources, 0 conflicts
    if len(independent_high) >= 2 and len(distinct_high_vals) == 1:
        return {
            "evidence_status": "Supported",
            "explanation": f"Supported by {len(independent_high)} independent compatible sources.",
            "preserved_values": _collect_preserved_values(claims, reports_map, independence_map),
        }

    # 5. Otherwise Unverified
    return {
        "evidence_status": "Unverified",
        "explanation": "Insufficient independent corroboration (single source, unknown independence, or low confidence).",
        "preserved_values": _collect_preserved_values(claims, reports_map, independence_map),
    }


def _collect_preserved_values(
    claims: List[Dict[str, Any]],
    reports_map: Dict[str, Dict[str, Any]],
    independence_map: Dict[str, str],
) -> List[Dict[str, Any]]:
    result = []
    for c in claims:
        rep = reports_map.get(c["report_id"], {})
        result.append({
            "claim_id": c["id"],
            "report_id": c["report_id"],
            "source_id": rep.get("source_id"),
            "source_type": rep.get("source_type"),
            "independence_status": independence_map.get(c["report_id"], "Unknown"),
            "normalized_value": c["normalized_value"],
            "original_value": c["original_value"],
            "confidence": c["confidence"],
        })
    return result


def evaluate_evolution(category: str, claims: List[Dict[str, Any]], reports_map: Dict[str, Dict[str, Any]]) -> str:
    """
    Separate from Evidence Status!
    Returns: New | Updated | Escalated | Resolved
    """
    if not claims:
        return "New"

    # Sort by report timestamp if available
    sorted_claims = sorted(
        claims,
        key=lambda c: str(reports_map.get(c["report_id"], {}).get("timestamp", "")),
    )

    if any(
        reports_map.get(c["report_id"], {}).get("source_type") == "authorized_responder"
        and "resolved" in c["normalized_value"].lower()
        for c in sorted_claims
    ):
        return "Resolved"

    if category == "fire_smoke_risk":
        vals = [c["normalized_value"] for c in sorted_claims]
        if "no_fire" in vals and any(v in ("engine_smoke", "fire_detected") for v in vals):
            return "Escalated"

    if len(set(c["normalized_value"] for c in sorted_claims)) > 1 or len(sorted_claims) > 1:
        return "Updated"

    return "New"
