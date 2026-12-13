"""Centre discovery, freshness/provenance resolver, recommendation scoring, and Before You Leave."""

from __future__ import annotations

import math
from datetime import datetime, time, timedelta

from sqlalchemy.orm import Session

from app.core.time import age_minutes, ensure_local, iso, now_local
from app.db.models import Centre, CentreStatusEvent, SystemPortalStatus

DEFAULT_LAT = 13.0338
DEFAULT_LNG = 80.2680
DEFAULT_TALUK = "Mylapore"

FRESH_MAX_MINUTES = 20
AGING_MAX_MINUTES = 60


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def _parse_hhmm(value: str) -> time:
    hh, mm = value.split(":")
    return time(hour=int(hh), minute=int(mm))


def _freshness_label(age_min: int) -> str:
    if age_min <= FRESH_MAX_MINUTES:
        return "fresh"
    if age_min <= AGING_MAX_MINUTES:
        return "aging"
    return "stale"


def effective_status(centre: Centre, age_min: int) -> str:
    if not centre.operator_available or centre.operational_status == "unavailable" or not centre.connectivity_ok:
        return "unavailable"
    if age_min > AGING_MAX_MINUTES or centre.operational_status == "unconfirmed":
        return "unconfirmed"
    return "operational"


def display_status_label(status_eff: str, freshness: str) -> str:
    if status_eff == "unavailable":
        return "unavailable"
    if status_eff == "unconfirmed":
        return "outdated" if freshness == "stale" else "unconfirmed"
    return "confirmed"


def portal_summary(session: Session, *, now: datetime | None = None) -> dict:
    ref = now or now_local()
    row = session.get(SystemPortalStatus, "tn_esevai_portal")
    if row is None:
        return {
            "id": "tn_esevai_portal",
            "portal_name": "TN e-Sevai / Revenue Portal (SIMULATED)",
            "status": "operational",
            "affected_services": [],
            "source_type": "operator_reported",
            "note_en": "Simulated portal status normal.",
            "note_ta": "உருவகப்படுத்தப்பட்ட போர்டல் இயங்குகிறது.",
            "updated_at": iso(ref),
            "age_minutes": 0,
            "is_simulated": True,
        }
    return {
        "id": row.id,
        "portal_name": row.portal_name,
        "status": row.status,
        "affected_services": row.affected_services,
        "source_type": row.source_type,
        "note_en": row.note_en,
        "note_ta": row.note_ta,
        "updated_at": iso(row.updated_at),
        "age_minutes": age_minutes(row.updated_at, reference=ref),
        "is_simulated": True,
    }


def serialize_centre(
    centre: Centre,
    *,
    lat: float = DEFAULT_LAT,
    lng: float = DEFAULT_LNG,
    citizen_taluk: str = DEFAULT_TALUK,
    now: datetime | None = None,
) -> dict:
    ref = now or now_local()
    age_min = age_minutes(centre.status_updated_at, reference=ref)
    freshness = _freshness_label(age_min)
    status_eff = effective_status(centre, age_min)
    dist_km = haversine_km(lat, lng, centre.lat, centre.lng)
    travel_min = max(5, int(round(dist_km * 3.5 + 4)))

    walkin_wait = centre.active_queue_walkin * centre.avg_service_minutes
    appt_wait = centre.active_queue_appointment * max(4, centre.avg_service_minutes // 2)
    walkin_pct = int(round(centre.walkin_capacity_ratio * 100))

    in_jurisdiction = any(
        t.lower() == citizen_taluk.strip().lower() for t in centre.jurisdiction_taluks
    )
    overcharge_services = [
        svc
        for svc, charged in centre.centre_fees_inr.items()
        if charged > centre.official_fees_inr.get(svc, 60)
    ]

    return {
        "id": centre.id,
        "name_en": centre.name_en,
        "name_ta": centre.name_ta,
        "registration_code": centre.registration_code,
        "registration_verified": centre.registration_verified,
        "onboarded_by": centre.onboarded_by,
        "district": centre.district,
        "taluk": centre.taluk,
        "jurisdiction_taluks": centre.jurisdiction_taluks,
        "in_jurisdiction": in_jurisdiction,
        "address_en": centre.address_en,
        "address_ta": centre.address_ta,
        "lat": centre.lat,
        "lng": centre.lng,
        "distance_km": dist_km,
        "estimated_travel_minutes": travel_min,
        "operating_hours": {
            "open": centre.open_time,
            "close": centre.close_time,
            "lunch_start": centre.lunch_start,
            "lunch_end": centre.lunch_end,
        },
        "supported_services": centre.supported_services,
        "official_fees_inr": centre.official_fees_inr,
        "centre_fees_inr": centre.centre_fees_inr,
        "overcharge_flagged": len(overcharge_services) > 0,
        "overcharge_services": overcharge_services,
        "govt_processing_days": centre.govt_processing_days,
        "operational_status": status_eff,
        "display_status": display_status_label(status_eff, freshness),
        "reported_status": centre.operational_status,
        "status_source": centre.status_source,
        "status_updated_at": iso(centre.status_updated_at),
        "age_minutes": age_min,
        "freshness": freshness,
        "equipment": {
            "operator_available": centre.operator_available,
            "biometric_ready": centre.biometric_ready,
            "printer_ready": centre.printer_ready,
            "connectivity_ok": centre.connectivity_ok,
        },
        "queue": {
            "walkin_count": centre.active_queue_walkin,
            "appointment_count": centre.active_queue_appointment,
            "walkin_wait_minutes": walkin_wait,
            "appointment_wait_minutes": appt_wait,
            "walkin_capacity_pct": walkin_pct,
            "appointment_capacity_pct": 100 - walkin_pct,
            "avg_service_minutes": centre.avg_service_minutes,
        },
        "last_disruption_reason": centre.last_disruption_reason,
        "is_simulated": True,
    }


def score_and_recommend(
    session: Session,
    *,
    certificate_types: list[str],
    lat: float = DEFAULT_LAT,
    lng: float = DEFAULT_LNG,
    citizen_taluk: str = DEFAULT_TALUK,
    queue_mode: str = "appointment",
    exclude_centre_id: str | None = None,
) -> dict:
    now = now_local()
    portal = portal_summary(session, now=now)
    portal_outage = portal["status"] == "outage" and (
        not portal["affected_services"]
        or any(svc in portal["affected_services"] for svc in certificate_types)
    )

    rows = session.query(Centre).all()
    ranked: list[dict] = []

    for row in rows:
        if exclude_centre_id and row.id == exclude_centre_id:
            continue
        item = serialize_centre(row, lat=lat, lng=lng, citizen_taluk=citizen_taluk, now=now)
        reasons: list[str] = []
        blockers: list[str] = []
        score = 100.0

        unsupported = [svc for svc in certificate_types if svc not in row.supported_services]
        if unsupported:
            blockers.append(f"Does not support: {', '.join(unsupported)}")
            score -= 80

        if portal_outage:
            blockers.append(
                "Shared TN e-Sevai portal outage — switching centres will not allow filing until portal recovers"
            )
            score -= 50

        if item["operational_status"] == "operational":
            if item["status_source"] == "independently_verified":
                reasons.append(f"Independently verified {item['age_minutes']} min ago")
                score += 18
            else:
                reasons.append(f"Confirmed {item['status_source'].replace('_', ' ')} {item['age_minutes']} min ago")
                score += 10
        elif item["operational_status"] == "unconfirmed":
            blockers.append(f"Status unconfirmed (last update {item['age_minutes']} min ago)")
            score -= 35
        else:
            blockers.append(item["last_disruption_reason"] or "Reported unavailable / operator away")
            score -= 90

        if item["in_jurisdiction"]:
            reasons.append(f"Covers {citizen_taluk} jurisdiction")
            score += 15
        else:
            blockers.append(f"Outside {citizen_taluk} jurisdiction (serves {', '.join(row.jurisdiction_taluks)})")
            score -= 30

        eq = item["equipment"]
        if not eq["biometric_ready"]:
            blockers.append("Biometric scanner offline")
            score -= 45
        if not eq["printer_ready"]:
            blockers.append("Receipt printer offline (SMS acknowledgement only)")
            score -= 8
        if not eq["connectivity_ok"]:
            blockers.append("Centre internet connectivity down")
            score -= 70

        wait = (
            item["queue"]["walkin_wait_minutes"]
            if queue_mode == "walkin"
            else item["queue"]["appointment_wait_minutes"]
        )
        if wait <= 15:
            reasons.append(f"Short {queue_mode} wait (~{wait} min)")
            score += 10
        elif wait > 40:
            blockers.append(f"Long {queue_mode} queue (~{wait} min wait)")
            score -= 18

        if item["overcharge_flagged"]:
            blockers.append("Reported service fee exceeds official Rs 60 benchmark")
            score -= 15
        else:
            reasons.append("Official Rs 60 benchmark fee")

        score -= item["distance_km"] * 2.5

        item["reasons"] = reasons
        item["blockers"] = blockers
        item["score"] = round(score, 1)
        item["recommended"] = (
            item["operational_status"] == "operational"
            and item["in_jurisdiction"]
            and not unsupported
            and eq["biometric_ready"]
            and eq["connectivity_ok"]
            and not item["overcharge_flagged"]
            and not portal_outage
        )
        if item["recommended"]:
            item["recommendation_summary"] = (
                f"Recommended: {' · '.join(reasons[:3])}"
                if reasons
                else "Meets open, jurisdiction, hardware, and fee checks"
            )
        elif blockers:
            item["recommendation_summary"] = f"Not recommended: {blockers[0]}"
        else:
            item["recommendation_summary"] = "Check availability and fees before visiting"
        ranked.append(item)

    ranked.sort(key=lambda c: (-int(c["recommended"]), -c["score"], c["distance_km"]))
    return {
        "portal": portal,
        "portal_outage": portal_outage,
        "queue_mode": queue_mode,
        "citizen_taluk": citizen_taluk,
        "centres": ranked,
        "is_simulated": True,
    }


def _suggest_reachable_slot(
    now: datetime,
    *,
    travel: int,
    prep_buffer: int,
    wait_min: int,
    service_min: int,
    open_t: time,
    close_t: time,
    lunch_s: time,
    lunch_e: time,
) -> tuple[str, str]:
    earliest = now + timedelta(minutes=travel + prep_buffer + 5)
    candidate_dt = earliest
    if earliest.date() == now.date():
        t_cur = candidate_dt.timetz().replace(tzinfo=None)
        if t_cur < open_t:
            candidate_dt = now.replace(hour=open_t.hour, minute=open_t.minute, second=0, microsecond=0)
            t_cur = open_t
        if lunch_s <= t_cur < lunch_e:
            candidate_dt = now.replace(hour=lunch_e.hour, minute=lunch_e.minute, second=0, microsecond=0)
        finish_dt = candidate_dt + timedelta(minutes=wait_min + service_min)
        if finish_dt.date() == now.date() and finish_dt.timetz().replace(tzinfo=None) <= close_t:
            return candidate_dt.strftime("%H:%M"), "today"

    tomorrow_open = (now + timedelta(days=1)).replace(
        hour=max(open_t.hour, 10),
        minute=30 if open_t.hour < 10 else open_t.minute,
        second=0,
        microsecond=0,
    )
    return tomorrow_open.strftime("%H:%M"), "tomorrow"


def recheck_before_leaving(
    session: Session,
    *,
    centre_id: str,
    certificate_type: str,
    departure_in_minutes: int = 0,
    travel_minutes: int | None = None,
    prep_buffer_minutes: int = 15,
    queue_mode: str = "appointment",
    planned_visit_hhmm: str | None = None,
    planned_day: str | None = None,
    docs_ready: bool | None = None,
    missing_docs_count: int = 0,
    unsatisfied_groups_count: int = 0,
    unresolved_questions_count: int = 0,
    rules_verified: bool | None = None,
    lat: float = DEFAULT_LAT,
    lng: float = DEFAULT_LNG,
    citizen_taluk: str = DEFAULT_TALUK,
) -> dict:
    now = now_local()
    centre = session.get(Centre, centre_id)
    if centre is None:
        raise LookupError(f"Unknown centre '{centre_id}'")

    serialized = serialize_centre(centre, lat=lat, lng=lng, citizen_taluk=citizen_taluk, now=now)
    travel = travel_minutes if travel_minutes is not None else serialized["estimated_travel_minutes"]
    if planned_visit_hhmm:
        target_t = _parse_hhmm(planned_visit_hhmm)
        base_dt = now.replace(hour=target_t.hour, minute=target_t.minute, second=0, microsecond=0)
        if planned_day == "tomorrow":
            base_dt = base_dt + timedelta(days=1)
        arrival_dt = base_dt
        recommended_departure_dt = arrival_dt - timedelta(minutes=travel + prep_buffer_minutes)
        departure_slack_minutes = int(round((recommended_departure_dt - now).total_seconds() / 60))
        cannot_reach_on_time = departure_slack_minutes < 0
    else:
        recommended_departure_dt = now + timedelta(minutes=departure_in_minutes)
        arrival_dt = recommended_departure_dt + timedelta(minutes=travel + prep_buffer_minutes)
        departure_slack_minutes = departure_in_minutes
        cannot_reach_on_time = False

    wait_min = (
        serialized["queue"]["walkin_wait_minutes"]
        if queue_mode == "walkin"
        else serialized["queue"]["appointment_wait_minutes"]
    )
    service_min = centre.avg_service_minutes
    projected_service_dt = arrival_dt + timedelta(minutes=wait_min + service_min)

    portal = portal_summary(session, now=now)
    portal_outage = portal["status"] == "outage" and (
        not portal["affected_services"] or certificate_type in portal["affected_services"]
    )
    portal_degraded = portal["status"] == "degraded"

    open_t = _parse_hhmm(centre.open_time)
    close_t = _parse_hhmm(centre.close_time)
    lunch_s = _parse_hhmm(centre.lunch_start)
    lunch_e = _parse_hhmm(centre.lunch_end)

    arr_t = arrival_dt.timetz().replace(tzinfo=None)
    end_t = projected_service_dt.timetz().replace(tzinfo=None)
    arr_next_day = projected_service_dt.date() > arrival_dt.date()

    suggested_hhmm, suggested_day = _suggest_reachable_slot(
        now,
        travel=travel,
        prep_buffer=prep_buffer_minutes,
        wait_min=wait_min,
        service_min=service_min,
        open_t=open_t,
        close_t=close_t,
        lunch_s=lunch_s,
        lunch_e=lunch_e,
    )

    findings: list[dict] = []
    blockers: list[str] = []
    cautions: list[str] = []

    docs_incomplete = (docs_ready is False) or (missing_docs_count > 0) or (unsatisfied_groups_count > 0)
    has_unresolved = unresolved_questions_count > 0
    docs_blocked = docs_incomplete or has_unresolved
    if docs_blocked:
        detail_parts = []
        if missing_docs_count > 0:
            detail_parts.append(f"{missing_docs_count} required document(s) unchecked")
        if unsatisfied_groups_count > 0:
            detail_parts.append(f"{unsatisfied_groups_count} alternative proof group(s) need 1 document checked")
        if has_unresolved:
            detail_parts.append(f"{unresolved_questions_count} profile question(s) still unresolved")
        msg = "; ".join(detail_parts) if detail_parts else "Document checklist is incomplete."
        blockers.append(f"Documents & eligibility incomplete: {msg}.")
        findings.append({"check": "document_readiness", "status": "blocker", "detail": msg})
    else:
        findings.append(
            {
                "check": "document_readiness",
                "status": "ok",
                "detail": "Required checklist items and profile answers marked complete"
                if docs_ready is True
                else "No missing document flags reported",
            }
        )

    if portal_outage:
        blockers.append(
            f"Shared {portal['portal_name']} outage: {portal['note_en']} Wait until the portal recovers before travelling."
        )
        findings.append({"check": "shared_portal", "status": "blocker", "detail": portal["note_en"]})
    elif portal_degraded:
        cautions.append(f"Shared portal running slow: {portal['note_en']}")
        findings.append({"check": "shared_portal", "status": "caution", "detail": portal["note_en"]})
    else:
        findings.append({"check": "shared_portal", "status": "ok", "detail": "TN e-Sevai portal operational"})

    service_supported = certificate_type in centre.supported_services
    if not service_supported:
        blockers.append(f"Centre does not process {certificate_type} certificates.")
        findings.append({"check": "service_eligibility", "status": "blocker", "detail": f"Does not process {certificate_type}"})

    in_jurisdiction = serialized["in_jurisdiction"]
    if not in_jurisdiction:
        blockers.append(
            f"Outside {citizen_taluk} jurisdiction (serves {', '.join(centre.jurisdiction_taluks)})."
        )
        findings.append(
            {
                "check": "jurisdiction",
                "status": "blocker",
                "detail": f"Serves {', '.join(centre.jurisdiction_taluks)}, not {citizen_taluk}",
            }
        )
    elif service_supported:
        findings.append({"check": "service_eligibility", "status": "ok", "detail": f"Supports {certificate_type} in {citizen_taluk}"})

    centre_unavailable = serialized["operational_status"] == "unavailable"
    centre_outdated_or_unconfirmed = serialized["operational_status"] == "unconfirmed"
    if centre_unavailable:
        reason = centre.last_disruption_reason or "Operator unavailable / centre closed"
        blockers.append(f"{reason} (reported {serialized['age_minutes']} min ago)")
        findings.append({"check": "operator_status", "status": "blocker", "detail": reason})
    elif centre_outdated_or_unconfirmed:
        stale_note = (
            f"Status is outdated (last updated {serialized['age_minutes']} min ago)"
            if serialized["freshness"] == "stale"
            else f"Status unconfirmed ({serialized['age_minutes']} min ago)"
        )
        cautions.append(f"{stale_note}. Confirm live counter availability before travelling.")
        findings.append({"check": "operator_status", "status": "caution", "detail": stale_note})
    else:
        findings.append(
            {
                "check": "operator_status",
                "status": "ok",
                "detail": f"Confirmed operational ({serialized['age_minutes']} min ago)",
            }
        )

    equipment_blocked = (not centre.biometric_ready) or (not centre.connectivity_ok)
    if not centre.biometric_ready:
        blockers.append("Biometric hardware offline; submission cannot be completed.")
        findings.append({"check": "equipment", "status": "blocker", "detail": "Biometric scanner offline"})
    elif not centre.connectivity_ok:
        blockers.append("Centre internet connectivity offline; portal login unavailable.")
        findings.append({"check": "equipment", "status": "blocker", "detail": "Connectivity offline"})
    elif not centre.printer_ready:
        cautions.append("Receipt printer offline (SMS acknowledgement issued instead).")
        findings.append({"check": "equipment", "status": "caution", "detail": "Receipt printer offline"})
    else:
        findings.append({"check": "equipment", "status": "ok", "detail": "Operator, biometric, printer, and internet ready"})

    if cannot_reach_on_time:
        dep_hhmm = recommended_departure_dt.strftime("%H:%M")
        blockers.append(
            f"Recommended departure ({dep_hhmm} IST) has passed by {abs(departure_slack_minutes)} min; reschedule to {suggested_hhmm} ({suggested_day})."
        )
        findings.append(
            {
                "check": "departure_window",
                "status": "blocker",
                "detail": f"Missed departure by {abs(departure_slack_minutes)} min",
            }
        )
    else:
        findings.append(
            {
                "check": "departure_window",
                "status": "ok",
                "detail": f"Leave by {recommended_departure_dt.strftime('%H:%M')} IST ({departure_slack_minutes} min margin)",
            }
        )

    outside_hours = arr_t < open_t or end_t > close_t or arr_next_day
    lunch_overlap = lunch_s <= arr_t < lunch_e
    if outside_hours:
        blockers.append(
            f"Projected completion ({projected_service_dt.strftime('%H:%M')}) falls outside centre hours ({centre.open_time}-{centre.close_time})."
        )
        findings.append({"check": "operating_hours", "status": "blocker", "detail": "Outside open window"})
    elif lunch_overlap:
        cautions.append(
            f"Expected arrival ({arr_t.strftime('%H:%M')}) falls during lunch break ({centre.lunch_start}-{centre.lunch_end})."
        )
        findings.append({"check": "operating_hours", "status": "caution", "detail": "Lunch break overlap"})
    else:
        findings.append({"check": "operating_hours", "status": "ok", "detail": f"Fits within {centre.open_time}-{centre.close_time}"})

    if wait_min > 45:
        cautions.append(f"Current {queue_mode} wait is ~{wait_min} min; an appointment slot may be faster.")
        findings.append({"check": "queue_conditions", "status": "caution", "detail": f"~{wait_min} min wait"})
    else:
        findings.append({"check": "queue_conditions", "status": "ok", "detail": f"~{wait_min} min {queue_mode} wait"})

    official_fee = centre.official_fees_inr.get(certificate_type, 60)
    centre_fee = centre.centre_fees_inr.get(certificate_type, official_fee)
    overcharging = centre_fee > official_fee
    if overcharging:
        cautions.append(f"Centre fee reported at Rs {centre_fee} vs official Rs {official_fee}.")

    # Determine specific Citizen Decision Card code without ever showing unconditional GO AHEAD
    centre_problem = centre_unavailable or equipment_blocked or (not service_supported) or (not in_jurisdiction)
    schedule_problem = cannot_reach_on_time or outside_hours

    if portal_outage:
        decision_code = "reschedule_visit"
        verdict = "do_not_leave_yet"
        cta = "Wait for shared portal recovery"
    elif docs_blocked:
        decision_code = "prepare_documents_first"
        verdict = "do_not_leave_yet"
        cta = "Complete documents & unanswered questions first"
    elif centre_problem:
        decision_code = "choose_another_centre"
        verdict = "do_not_leave_yet"
        cta = "Switch to an eligible confirmed centre"
    elif schedule_problem:
        decision_code = "reschedule_visit"
        verdict = "do_not_leave_yet"
        cta = f"Reschedule arrival to {suggested_hhmm} ({suggested_day})"
    elif centre_outdated_or_unconfirmed or portal_degraded or not centre.printer_ready or lunch_overlap or wait_min > 45 or overcharging:
        decision_code = "confirm_centre_availability"
        verdict = "call_before_travelling"
        cta = "Confirm live centre availability before leaving"
    else:
        decision_code = "ready_to_leave"
        verdict = "go_ahead"
        cta = "Ready for planned visit (verify draft/simulated notices)"

    alternatives: list[dict] = []
    if (blockers or cautions) and not portal_outage:
        rec = score_and_recommend(
            session,
            certificate_types=[certificate_type],
            lat=lat,
            lng=lng,
            citizen_taluk=citizen_taluk,
            queue_mode=queue_mode,
            exclude_centre_id=centre.id,
        )
        alternatives = [c for c in rec["centres"] if c["recommended"]][:3]

    disclosure_parts = ["Centre status and queues use SIMULATED prototype data."]
    if rules_verified is False or rules_verified is None:
        disclosure_parts.append("Certificate guidelines are unverified drafts — confirm originals at the counter.")

    return {
        "verdict": verdict,
        "decision_code": decision_code,
        "display_status": serialized["display_status"],
        "recommended_cta": cta,
        "suppress_redirection": portal_outage,
        "unconditional_recommendation": False,
        "disclosure_note": " ".join(disclosure_parts),
        "centre": serialized,
        "portal": portal,
        "timing": {
            "checked_at": iso(now),
            "departure_in_minutes": departure_in_minutes,
            "departure_slack_minutes": departure_slack_minutes,
            "cannot_reach_on_time": cannot_reach_on_time,
            "recommended_departure_iso": iso(recommended_departure_dt),
            "travel_minutes": travel,
            "prep_buffer_minutes": prep_buffer_minutes,
            "estimated_arrival_iso": iso(arrival_dt),
            "estimated_wait_minutes": wait_min,
            "service_duration_minutes": service_min,
            "estimated_finish_iso": iso(projected_service_dt),
            "suggested_reschedule_hhmm": suggested_hhmm,
            "suggested_reschedule_day": suggested_day,
        },
        "estimated_fee_inr": centre_fee,
        "official_fee_inr": official_fee,
        "overcharge_flagged": overcharging,
        "findings": findings,
        "blockers": blockers,
        "cautions": cautions,
        "alternatives": alternatives,
        "is_simulated": True,
    }


def record_status_event(session: Session, centre: Centre, reason: str | None = None) -> None:
    session.add(
        CentreStatusEvent(
            centre_id=centre.id,
            operational_status=centre.operational_status,
            source_type=centre.status_source,
            operator_available=centre.operator_available,
            equipment_ok=(centre.biometric_ready and centre.printer_ready and centre.connectivity_ok),
            queue_length=centre.active_queue_walkin + centre.active_queue_appointment,
            reason=reason or centre.last_disruption_reason,
            is_simulated=True,
            created_at=ensure_local(centre.status_updated_at),
        )
    )
