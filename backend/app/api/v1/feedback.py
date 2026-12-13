"""Citizen status feedback, disruption reports, overcharging reports, and unsuccessful visits."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.time import iso, now_local
from app.db.models import Centre, FeedbackReport
from app.db.session import get_session
from app.domain.constants import SOURCE_CITIZEN_REPORTED
from app.llm.scrub import scrub_citizen_text
from app.services.centre_service import record_status_event

router = APIRouter(prefix="/feedback", tags=["feedback"])


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: str
    report_type: Literal["status_confirm", "disruption", "overcharging", "unsuccessful_visit"]
    certificate_type: Literal["income", "community", "nativity"] | None = None
    quoted_fee_inr: int | None = Field(default=None, ge=0, le=5000)
    notes: str | None = Field(default=None, max_length=280)


@router.post("", summary="Submit citizen status verification, overcharging, or disruption report")
def submit_feedback(
    request: FeedbackRequest,
    db: Session = Depends(get_session),
) -> dict:
    centre = db.get(Centre, request.centre_id)
    if centre is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CENTRE_NOT_FOUND", "message": f"Centre '{request.centre_id}' not found."},
        )

    cleaned_notes = None
    pii_scrubbed = False
    if request.notes:
        cleaned_notes, pii_scrubbed = scrub_citizen_text(request.notes)

    official_fee = (
        centre.official_fees_inr.get(request.certificate_type, 60)
        if request.certificate_type
        else 60
    )

    now = now_local()
    report = FeedbackReport(
        centre_id=centre.id,
        report_type=request.report_type,
        certificate_type=request.certificate_type,
        quoted_fee_inr=request.quoted_fee_inr,
        official_fee_inr=official_fee if request.report_type == "overcharging" else None,
        notes=cleaned_notes,
        source_type=SOURCE_CITIZEN_REPORTED,
        resolved=False,
        is_simulated=True,
        created_at=now,
    )
    db.add(report)

    if request.report_type == "status_confirm":
        centre.operational_status = "operational"
        centre.operator_available = True
        centre.status_source = SOURCE_CITIZEN_REPORTED
        centre.status_updated_at = now
        centre.last_disruption_reason = None
        record_status_event(db, centre, reason=cleaned_notes or "Citizen confirmed counter open")
    elif request.report_type == "disruption":
        centre.operational_status = "unconfirmed"
        centre.status_source = SOURCE_CITIZEN_REPORTED
        centre.status_updated_at = now
        centre.last_disruption_reason = cleaned_notes or "Citizen reported counter disruption"
        record_status_event(db, centre, reason=centre.last_disruption_reason)
    elif request.report_type == "overcharging" and request.quoted_fee_inr is not None and request.certificate_type:
        fees = dict(centre.centre_fees_inr)
        fees[request.certificate_type] = request.quoted_fee_inr
        centre.centre_fees_inr = fees

    db.commit()
    db.refresh(report)
    return {
        "id": report.id,
        "centre_id": report.centre_id,
        "report_type": report.report_type,
        "quoted_fee_inr": report.quoted_fee_inr,
        "official_fee_inr": report.official_fee_inr,
        "overcharge_amount_inr": (
            max(0, report.quoted_fee_inr - report.official_fee_inr)
            if report.quoted_fee_inr is not None and report.official_fee_inr is not None
            else None
        ),
        "pii_scrubbed": pii_scrubbed,
        "source_type": report.source_type,
        "is_simulated": True,
        "created_at": iso(report.created_at),
    }


@router.get("", summary="List recent citizen feedback reports (SIMULATED)")
def list_feedback(
    centre_id: str | None = Query(default=None),
    db: Session = Depends(get_session),
) -> dict:
    q = db.query(FeedbackReport)
    if centre_id:
        q = q.filter(FeedbackReport.centre_id == centre_id)
    rows = q.order_by(FeedbackReport.created_at.desc()).limit(30).all()
    return {
        "is_simulated": True,
        "reports": [
            {
                "id": r.id,
                "centre_id": r.centre_id,
                "report_type": r.report_type,
                "certificate_type": r.certificate_type,
                "quoted_fee_inr": r.quoted_fee_inr,
                "official_fee_inr": r.official_fee_inr,
                "notes": r.notes,
                "source_type": r.source_type,
                "resolved": r.resolved,
                "is_simulated": True,
                "created_at": iso(r.created_at),
            }
            for r in rows
        ],
    }
