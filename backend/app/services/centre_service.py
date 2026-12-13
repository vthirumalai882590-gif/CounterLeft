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
            and not portal_outage
        )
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
        arrival_dt = base_dt
    else:
        arrival_dt = now + timedelta(minutes=departure_in_minutes + travel + prep_buffer_minutes)

    wait_min = (
        serialized["queue"]["walkin_wait_minutes"]
        if queue_mode == "walkin"
        else serialized["queue"]["appointment_wait_minutes"]
    )
    projected_service_dt = arrival_dt + timedelta(minutes=wait_min)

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

    findings: list[dict] = []
    blockers: list[str] = []
    cautions: list[str] = []

    if portal_outage:
        blockers.append(
            f"Shared {portal['portal_name']} outage: {portal['note_en']} Do not travel to any centre until portal recovers."
        )
        findings.append({"check": "shared_portal", "status": "blocker", "detail": portal["note_en"]})
    elif portal_degraded:
        cautions.append(f"Shared portal running slow: {portal['note_en']}")
        findings.append({"check": "shared_portal", "status": "caution", "detail": portal["note_en"]})
    else:
        findings.append({"check": "shared_portal", "status": "ok", "detail": "TN e-Sevai portal operational"})

    if certificate_type not in centre.supported_services:
        blockers.append(f"Centre does not process {certificate_type} certificates.")

    if serialized["operational_status"] == "unavailable":
        reason = centre.last_disruption_reason or "Operator unavailable / centre closed"
        blockers.append(f"{reason} (source: {centre.status_source}, {serialized['age_minutes']} min ago)")
        findings.append({"check": "operator_status", "status": "blocker", "detail": reason})
    elif serialized["operational_status"] == "unconfirmed":
        cautions.append(
            f"Status unconfirmed: last check-in was {serialized['age_minutes']} min ago (> {AGING_MAX_MINUTES} min)."
        )
        findings.append({"check": "operator_status", "status": "caution", "detail": "Stale check-in"})
    else:
        findings.append(
            {
                "check": "operator_status",
                "status": "ok",
                "detail": f"Confirmed operational ({centre.status_source}, {serialized['age_minutes']} min ago)",
            }
        )

    if not centre.biometric_ready:
        blockers.append("Biometric hardware offline; e-Sevai submission blocked.")
        findings.append({"check": "equipment", "status": "blocker", "detail": "Biometric offline"})
    elif not centre.printer_ready:
        cautions.append("Receipt printer offline (SMS acknowledgement issued instead).")
        findings.append({"check": "equipment", "status": "caution", "detail": "Printer offline"})
    else:
        findings.append({"check": "equipment", "status": "ok", "detail": "Biometric, printer, and internet ready"})

    if arr_t < open_t or end_t > close_t:
        blockers.append(
            f"Projected finish ({end_t.strftime('%H:%M')}) falls outside centre hours ({centre.open_time}-{centre.close_time})."
        )
        findings.append({"check": "operating_hours", "status": "blocker", "detail": "Outside open window"})
    elif lunch_s <= arr_t < lunch_e:
        cautions.append(
            f"Arrival ({arr_t.strftime('%H:%M')}) falls during lunch break ({centre.lunch_start}-{centre.lunch_end})."
        )
        findings.append({"check": "operating_hours", "status": "caution", "detail": "Lunch break overlap"})
    else:
        findings.append({"check": "operating_hours", "status": "ok", "detail": f"Fits within {centre.open_time}-{centre.close_time}"})

    if not serialized["in_jurisdiction"]:
        cautions.append(f"Centre may be outside {citizen_taluk} jurisdiction; confirm before travelling.")

    if wait_min > 45:
        cautions.append(f"Current {queue_mode} wait is ~{wait_min} min; consider booking an appointment slot.")

    if blockers:
        verdict = "do_not_leave_yet"
        cta = "Wait for portal recovery" if portal_outage else "Switch centre or reschedule"
    elif cautions:
        verdict = "call_before_travelling"
        cta = "Call or send WhatsApp enquiry before travelling"
    else:
        verdict = "go_ahead"
        cta = "Leave with your checklist ready"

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

    return {
        "verdict": verdict,
        "recommended_cta": cta,
        "suppress_redirection": portal_outage,
        "centre": serialized,
        "portal": portal,
        "timing": {
            "checked_at": iso(now),
            "departure_in_minutes": departure_in_minutes,
            "travel_minutes": travel,
            "prep_buffer_minutes": prep_buffer_minutes,
            "estimated_arrival_iso": iso(arrival_dt),
            "estimated_wait_minutes": wait_min,
            "estimated_finish_iso": iso(projected_service_dt),
        },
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
