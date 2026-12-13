"""Operator dashboard endpoints & controlled hackathon demo scenario triggers."""

from __future__ import annotations

from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.security import require_operator
from app.core.time import iso, now_local
from app.db.models import AdvanceEnquiry, Appointment, Centre, FeedbackReport, SystemPortalStatus
from app.db.seed import OFFICIAL_FEES, reset_simulated_data
from app.db.session import get_session
from app.domain.constants import SOURCE_OPERATOR_REPORTED
from app.llm.scrub import scrub_citizen_text
from app.services.centre_service import portal_summary, record_status_event, serialize_centre

router = APIRouter(
    prefix="/operator",
    tags=["operator"],
    dependencies=[Depends(require_operator)],
)


class UpdateCentreStatusRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    operational_status: Literal["operational", "unconfirmed", "unavailable"] | None = None
    operator_available: bool | None = None
    biometric_ready: bool | None = None
    printer_ready: bool | None = None
    connectivity_ok: bool | None = None
    active_queue_walkin: int | None = Field(default=None, ge=0, le=200)
    active_queue_appointment: int | None = Field(default=None, ge=0, le=200)
    walkin_capacity_ratio: float | None = Field(default=None, ge=0.0, le=1.0)
    quoted_income_fee_inr: int | None = Field(default=None, ge=0, le=2000)
    last_disruption_reason: str | None = Field(default=None, max_length=240)


class ReplyEnquiryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reply_text: str = Field(min_length=2, max_length=500)


class UpdatePortalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["operational", "degraded", "outage"]
    affected_services: list[Literal["income", "community", "nativity"]] = Field(default_factory=list)
    note_en: str = Field(default="", max_length=240)
    note_ta: str = Field(default="", max_length=240)


@router.get("/overview", summary="Operator dashboard overview (SIMULATED centres, queues, enquiries, reports)")
def overview(db: Session = Depends(get_session)) -> dict:
    now = now_local()
    centres = [serialize_centre(c, now=now) for c in db.query(Centre).order_by(Centre.id).all()]
    enquiries = db.query(AdvanceEnquiry).order_by(AdvanceEnquiry.created_at.desc()).limit(30).all()
    reports = db.query(FeedbackReport).order_by(FeedbackReport.created_at.desc()).limit(30).all()
    appts = db.query(Appointment).order_by(Appointment.created_at.desc()).limit(30).all()
    centre_names = {c["id"]: c["name_en"] for c in centres}
    return {
        "portal": portal_summary(db, now=now),
        "centres": centres,
        "enquiries": [
            {
                "id": e.id,
                "centre_id": e.centre_id,
                "centre_name_en": centre_names.get(e.centre_id, e.centre_id),
                "certificate_type": e.certificate_type,
                "checklist_ready_count": e.checklist_ready_count,
                "checklist_total_count": e.checklist_total_count,
                "deadline_window": e.deadline_window,
                "message_text": e.message_text,
                "status": e.status,
                "operator_reply": e.operator_reply,
                "created_at": iso(e.created_at),
                "replied_at": iso(e.replied_at) if e.replied_at else None,
                "is_simulated": True,
            }
            for e in enquiries
        ],
        "reports": [
            {
                "id": r.id,
                "centre_id": r.centre_id,
                "centre_name_en": centre_names.get(r.centre_id, r.centre_id),
                "report_type": r.report_type,
                "certificate_type": r.certificate_type,
                "quoted_fee_inr": r.quoted_fee_inr,
                "official_fee_inr": r.official_fee_inr,
                "notes": r.notes,
                "resolved": r.resolved,
                "created_at": iso(r.created_at),
                "is_simulated": True,
            }
            for r in reports
        ],
        "appointments_count": len(appts),
        "is_simulated": True,
    }


@router.post("/centres/{centre_id}/status", summary="Operator check-in / equipment / queue update")
def update_centre_status(
    centre_id: str,
    request: UpdateCentreStatusRequest,
    db: Session = Depends(get_session),
) -> dict:
    centre = db.get(Centre, centre_id)
    if centre is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CENTRE_NOT_FOUND", "message": f"Centre '{centre_id}' not found."},
        )

    now = now_local()
    if request.operational_status is not None:
        centre.operational_status = request.operational_status
        if request.operational_status == "operational" and request.operator_available is None:
            centre.operator_available = True
        elif request.operational_status == "unavailable" and request.operator_available is None:
            centre.operator_available = False
    if request.operator_available is not None:
        centre.operator_available = request.operator_available
        if not request.operator_available and request.operational_status is None:
            centre.operational_status = "unavailable"
        elif request.operator_available and request.operational_status is None:
            centre.operational_status = "operational"
    if request.biometric_ready is not None:
        centre.biometric_ready = request.biometric_ready
    if request.printer_ready is not None:
        centre.printer_ready = request.printer_ready
    if request.connectivity_ok is not None:
        centre.connectivity_ok = request.connectivity_ok
    if request.active_queue_walkin is not None:
        centre.active_queue_walkin = request.active_queue_walkin
    if request.active_queue_appointment is not None:
        centre.active_queue_appointment = request.active_queue_appointment
    if request.walkin_capacity_ratio is not None:
        centre.walkin_capacity_ratio = request.walkin_capacity_ratio
    if request.quoted_income_fee_inr is not None:
        fees = dict(centre.centre_fees_inr)
        fees["income"] = request.quoted_income_fee_inr
        centre.centre_fees_inr = fees
    if request.last_disruption_reason is not None:
        cleaned, _ = scrub_citizen_text(request.last_disruption_reason)
        centre.last_disruption_reason = cleaned or None
    elif centre.operational_status == "operational" and centre.biometric_ready and centre.printer_ready:
        centre.last_disruption_reason = None

    centre.status_source = SOURCE_OPERATOR_REPORTED
    centre.status_updated_at = now
    record_status_event(db, centre)
    db.commit()
    db.refresh(centre)
    return serialize_centre(centre, now=now)


@router.post("/enquiries/{enquiry_id}/reply", summary="Reply to a citizen advance enquiry")
def reply_enquiry(
    enquiry_id: int,
    request: ReplyEnquiryRequest,
    db: Session = Depends(get_session),
) -> dict:
    row = db.get(AdvanceEnquiry, enquiry_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "ENQUIRY_NOT_FOUND", "message": "Enquiry not found."},
        )
    cleaned, _ = scrub_citizen_text(request.reply_text)
    now = now_local()
    row.operator_reply = cleaned
    row.status = "replied"
    row.replied_at = now
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "status": row.status,
        "operator_reply": row.operator_reply,
        "replied_at": iso(now),
        "is_simulated": True,
    }


@router.post("/feedback/{report_id}/resolve", summary="Resolve a citizen report")
def resolve_feedback(report_id: int, db: Session = Depends(get_session)) -> dict:
    row = db.get(FeedbackReport, report_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "REPORT_NOT_FOUND", "message": "Feedback report not found."},
        )
    row.resolved = True
    centre = db.get(Centre, row.centre_id)
    if row.report_type == "overcharging" and centre is not None:
        centre.centre_fees_inr = dict(OFFICIAL_FEES)
    db.commit()
    return {"id": row.id, "resolved": True, "is_simulated": True}


@router.post("/portal-status", summary="Update shared TN e-Sevai portal status (SIMULATED)")
def update_portal(request: UpdatePortalRequest, db: Session = Depends(get_session)) -> dict:
    now = now_local()
    row = db.get(SystemPortalStatus, "tn_esevai_portal")
    if row is None:
        row = SystemPortalStatus(
            id="tn_esevai_portal",
            portal_name="TN e-Sevai / Revenue Portal (SIMULATED)",
            status=request.status,
            affected_services=list(request.affected_services),
            source_type=SOURCE_OPERATOR_REPORTED,
            note_en=request.note_en,
            note_ta=request.note_ta,
            updated_at=now,
            is_simulated=True,
        )
        db.add(row)
    else:
        row.status = request.status
        row.affected_services = list(request.affected_services)
        row.source_type = SOURCE_OPERATOR_REPORTED
        row.note_en = request.note_en or f"Portal status set to {request.status}."
        row.note_ta = request.note_ta or row.note_en
        row.updated_at = now
    db.commit()
    return portal_summary(db, now=now)


@router.post("/scenarios/reset", summary="Reset all SIMULATED centres and portal state to initial defaults")
def reset_scenarios(db: Session = Depends(get_session)) -> dict:
    reset_simulated_data(db)
    return {"reset": True, "portal": portal_summary(db), "is_simulated": True}


@router.post("/scenarios/{preset}", summary="Trigger controlled hackathon disruption/recovery demo scenarios")
def trigger_scenario(
    preset: Literal["santhome_disruption", "mylapore_reopen", "portal_outage", "portal_restore"],
    db: Session = Depends(get_session),
) -> dict:
    now = now_local()
    if preset == "santhome_disruption":
        c = db.get(Centre, "sim_chn_santhome_verified")
        if c:
            c.operational_status = "unavailable"
            c.operator_available = False
            c.status_source = SOURCE_OPERATOR_REPORTED
            c.status_updated_at = now - timedelta(minutes=2)
            c.last_disruption_reason = "Simulated sudden operator emergency leave (2 min ago)"
            record_status_event(db, c)
    elif preset == "mylapore_reopen":
        c = db.get(Centre, "sim_chn_mylapore_south")
        if c:
            c.operational_status = "operational"
            c.operator_available = True
            c.biometric_ready = True
            c.printer_ready = True
            c.connectivity_ok = True
            c.status_source = SOURCE_OPERATOR_REPORTED
            c.status_updated_at = now
            c.last_disruption_reason = None
            record_status_event(db, c, reason="Operator returned & checked in")
    elif preset == "portal_outage":
        p = db.get(SystemPortalStatus, "tn_esevai_portal")
        if p:
            p.status = "outage"
            p.affected_services = ["income", "community", "nativity"]
            p.source_type = SOURCE_OPERATOR_REPORTED
            p.note_en = "Simulated shared TN e-Sevai Revenue Portal outage across all centres."
            p.note_ta = "அனைத்து மையங்களிலும் TN e-Sevai போர்டல் தற்காலிக செயலிழப்பு."
            p.updated_at = now
    elif preset == "portal_restore":
        p = db.get(SystemPortalStatus, "tn_esevai_portal")
        if p:
            p.status = "operational"
            p.affected_services = []
            p.source_type = SOURCE_OPERATOR_REPORTED
            p.note_en = "Simulated portal monitor: revenue certificate filing responding normally."
            p.note_ta = "உருவகப்படுத்தப்பட்ட போர்டல் கண்காணிப்பு: சேவைகள் இயங்குகின்றன."
            p.updated_at = now
    db.commit()
    return {"preset": preset, "portal": portal_summary(db, now=now), "is_simulated": True}
