"""Before You Leave recheck engine + hybrid queue appointments & application tracker."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.v1.sessions import resolve_session_hash
from app.core.time import ensure_local, iso, now_local
from app.db.models import Appointment, Centre
from app.db.session import get_session
from app.llm.scrub import scrub_citizen_text
from app.services.centre_service import DEFAULT_LAT, DEFAULT_LNG, DEFAULT_TALUK, recheck_before_leaving

router = APIRouter(tags=["recheck"])


class RecheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: str
    certificate_type: Literal["income", "community", "nativity"] = "income"
    departure_in_minutes: int = Field(default=0, ge=0, le=360)
    travel_minutes: int | None = Field(default=None, ge=1, le=240)
    prep_buffer_minutes: int = Field(default=15, ge=0, le=90)
    queue_mode: Literal["appointment", "walkin"] = "appointment"
    planned_visit_hhmm: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    planned_day: Literal["today", "tomorrow"] | None = None
    docs_ready: bool | None = None
    missing_docs_count: int = Field(default=0, ge=0, le=100)
    unsatisfied_groups_count: int = Field(default=0, ge=0, le=30)
    unresolved_questions_count: int = Field(default=0, ge=0, le=30)
    rules_verified: bool | None = None
    lat: float = DEFAULT_LAT
    lng: float = DEFAULT_LNG
    citizen_taluk: str = DEFAULT_TALUK
    appointment_id: int | None = None


class CreateAppointmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: str
    certificate_type: Literal["income", "community", "nativity"] = "income"
    queue_mode: Literal["appointment", "walkin"] = "appointment"
    slot_hhmm: str = Field(default="10:30", pattern=r"^\d{2}:\d{2}$")
    travel_minutes: int = Field(default=20, ge=1, le=240)
    prep_buffer_minutes: int = Field(default=15, ge=0, le=90)
    followup_note: str | None = Field(default=None, max_length=160)
    reminder_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class UpdateAppointmentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: str | None = None
    slot_hhmm: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    status: Literal["booked", "checked_in", "completed", "cancelled"] | None = None
    application_stage: Literal[
        "planned",
        "submitted_at_centre",
        "vao_verification",
        "ri_review",
        "ready_for_download",
    ] | None = None
    followup_note: str | None = Field(default=None, max_length=160)
    reminder_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


def _serialize_appointment(row: Appointment, centre: Centre | None) -> dict:
    return {
        "id": row.id,
        "reference_code": row.reference_code,
        "centre_id": row.centre_id,
        "centre_name_en": centre.name_en if centre else row.centre_id,
        "centre_name_ta": centre.name_ta if centre else row.centre_id,
        "certificate_type": row.certificate_type,
        "queue_mode": row.queue_mode,
        "slot_time": iso(row.slot_time),
        "slot_hhmm": ensure_local(row.slot_time).strftime("%H:%M"),
        "travel_minutes": row.travel_minutes,
        "prep_buffer_minutes": row.prep_buffer_minutes,
        "status": row.status,
        "application_stage": row.application_stage,
        "followup_note": row.followup_note,
        "reminder_date": row.reminder_date,
        "last_recheck_verdict": row.last_recheck_verdict,
        "last_recheck_at": iso(row.last_recheck_at) if row.last_recheck_at else None,
        "official_tracking_url": "https://tnedistrict.tn.gov.in/",
        "is_simulated": True,
        "created_at": iso(row.created_at),
    }


def _slot_datetime(hhmm: str) -> datetime:
    hh, mm = (int(p) for p in hhmm.split(":"))
    now = now_local()
    candidate = now.replace(hour=hh, minute=mm, second=0, microsecond=0)
    if candidate < now - timedelta(hours=1):
        candidate = candidate + timedelta(days=1)
    return candidate


@router.post("/recheck", summary="Before You Leave: reassess centre & shared portal readiness")
def recheck(
    request: RecheckRequest,
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    try:
        result = recheck_before_leaving(
            db,
            centre_id=request.centre_id,
            certificate_type=request.certificate_type,
            departure_in_minutes=request.departure_in_minutes,
            travel_minutes=request.travel_minutes,
            prep_buffer_minutes=request.prep_buffer_minutes,
            queue_mode=request.queue_mode,
            planned_visit_hhmm=request.planned_visit_hhmm,
            planned_day=request.planned_day,
            docs_ready=request.docs_ready,
            missing_docs_count=request.missing_docs_count,
            unsatisfied_groups_count=request.unsatisfied_groups_count,
            unresolved_questions_count=request.unresolved_questions_count,
            rules_verified=request.rules_verified,
            lat=request.lat,
            lng=request.lng,
            citizen_taluk=request.citizen_taluk,
        )
    except LookupError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CENTRE_NOT_FOUND", "message": str(exc)},
        ) from None

    if request.appointment_id is not None and x_session_token:
        token_hash = resolve_session_hash(db, x_session_token)
        appt = db.get(Appointment, request.appointment_id)
        if appt is not None and appt.session_hash == token_hash:
            appt.last_recheck_verdict = result["verdict"]
            appt.last_recheck_at = now_local()
            if result["verdict"] == "do_not_leave_yet" and appt.status == "booked":
                appt.status = "reschedule_suggested"
            db.commit()

    return result


@router.post("/appointments", summary="Book an anonymous SIMULATED hybrid queue slot or walk-in intent")
def create_appointment(
    request: CreateAppointmentRequest,
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    token_hash = resolve_session_hash(db, x_session_token)
    centre = db.get(Centre, request.centre_id)
    if centre is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CENTRE_NOT_FOUND", "message": f"Centre '{request.centre_id}' not found."},
        )
    if request.certificate_type not in centre.supported_services:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "SERVICE_UNSUPPORTED",
                "message": f"Centre does not support '{request.certificate_type}'.",
            },
        )

    cleaned_note = None
    if request.followup_note:
        cleaned_note, _ = scrub_citizen_text(request.followup_note)

    now = now_local()
    ref_code = f"CS-2026-{secrets.token_hex(2).upper()}"
    row = Appointment(
        reference_code=ref_code,
        session_hash=token_hash,
        centre_id=centre.id,
        certificate_type=request.certificate_type,
        queue_mode=request.queue_mode,
        slot_time=_slot_datetime(request.slot_hhmm),
        travel_minutes=request.travel_minutes,
        prep_buffer_minutes=request.prep_buffer_minutes,
        status="booked",
        application_stage="planned",
        followup_note=cleaned_note,
        reminder_date=request.reminder_date,
        is_simulated=True,
        created_at=now,
    )
    if request.queue_mode == "walkin":
        centre.active_queue_walkin += 1
    else:
        centre.active_queue_appointment += 1

    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_appointment(row, centre)


@router.get("/appointments", summary="List appointments & follow-up trackers for current anonymous session")
def list_appointments(
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    token_hash = resolve_session_hash(db, x_session_token)
    rows = (
        db.query(Appointment)
        .filter(Appointment.session_hash == token_hash)
        .order_by(Appointment.created_at.desc())
        .all()
    )
    centres = {c.id: c for c in db.query(Centre).all()}
    return {
        "is_simulated": True,
        "appointments": [_serialize_appointment(r, centres.get(r.centre_id)) for r in rows],
    }


@router.patch("/appointments/{appointment_id}", summary="Reschedule, cancel, or update follow-up stage")
def update_appointment(
    appointment_id: int,
    request: UpdateAppointmentRequest,
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    token_hash = resolve_session_hash(db, x_session_token)
    row = db.get(Appointment, appointment_id)
    if row is None or row.session_hash != token_hash:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found for session."},
        )

    if request.centre_id is not None:
        new_centre = db.get(Centre, request.centre_id)
        if new_centre is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "CENTRE_NOT_FOUND", "message": f"Centre '{request.centre_id}' not found."},
            )
        row.centre_id = new_centre.id
        if row.status == "reschedule_suggested":
            row.status = "booked"

    if request.slot_hhmm is not None:
        row.slot_time = _slot_datetime(request.slot_hhmm)
        if row.status == "reschedule_suggested":
            row.status = "booked"
    if request.status is not None:
        row.status = request.status
    if request.application_stage is not None:
        row.application_stage = request.application_stage
    if request.followup_note is not None:
        cleaned, _ = scrub_citizen_text(request.followup_note)
        row.followup_note = cleaned
    if request.reminder_date is not None:
        row.reminder_date = request.reminder_date

    db.commit()
    db.refresh(row)
    centre = db.get(Centre, row.centre_id)
    return _serialize_appointment(row, centre)
