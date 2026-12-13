"""Structured, PII-free WhatsApp message builder & advance operator enquiries."""

from __future__ import annotations

from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.api.v1.sessions import resolve_session_hash
from app.core.time import iso, now_local
from app.db.models import AdvanceEnquiry, Centre
from app.db.session import get_session
from app.llm.scrub import scrub_citizen_text

router = APIRouter(tags=["whatsapp"])


class WhatsAppPrepareRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: str
    certificate_type: Literal["income", "community", "nativity"] = "income"
    locale: Literal["en", "ta", "hi", "tanglish"] = "en"
    ready_count: int = Field(default=0, ge=0, le=30)
    total_count: int = Field(default=0, ge=0, le=30)
    deadline_window: Literal["today", "this_week", "flexible"] = "this_week"
    visit_window: str = Field(default="10:30 AM - 12:00 PM", max_length=60)
    question_topic: str = Field(default="Confirm operator availability & fee", max_length=120)


class CreateEnquiryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    centre_id: str
    certificate_type: Literal["income", "community", "nativity"] = "income"
    ready_count: int = Field(default=0, ge=0, le=30)
    total_count: int = Field(default=0, ge=0, le=30)
    deadline_window: Literal["today", "this_week", "flexible"] = "this_week"
    message_text: str = Field(min_length=5, max_length=600)


def _format_whatsapp_message(centre: Centre, req: WhatsAppPrepareRequest) -> str:
    topic, _ = scrub_citizen_text(req.question_topic)
    svc_label = req.certificate_type.capitalize()
    fee = centre.official_fees_inr.get(req.certificate_type, 60)

    if req.locale == "ta":
        return (
            f"வணக்கம் {centre.name_ta} ({centre.registration_code}),\n"
            f"சேவை: {svc_label} சான்றிதழ்\n"
            f"தயாராக உள்ள ஆவணங்கள்: {req.ready_count}/{req.total_count}\n"
            f"வர விரும்பும் நேரம்: {req.visit_window} (கால அவகாசம்: {req.deadline_window})\n"
            f"கேள்வி: {topic}. அதிகாரப்பூர்வ கட்டணம் ரூ.{fee} மற்றும் ஆபரேட்டர் இருப்பை உறுதிப்படுத்தவும்.\n"
            "(குறிப்பு: ஆதார் எண், OTP அல்லது தனிப்பட்ட விவரங்கள் எதுவும் இதில் அனுப்பப்படவில்லை.)"
        )
    if req.locale == "hi":
        return (
            f"नमस्ते {centre.name_en} ({centre.registration_code}),\n"
            f"सेवा: {svc_label} प्रमाणपत्र\n"
            f"तैयार दस्तावेज़: {req.ready_count}/{req.total_count}\n"
            f"विज़िट समय: {req.visit_window} (समय सीमा: {req.deadline_window})\n"
            f"प्रश्न: {topic}। कृपया ऑपरेटर उपलब्धता और ₹{fee} शुल्क की पुष्टि करें।\n"
            "(नोट: इसमें कोई आधार नंबर, OTP या पासवर्ड साझा नहीं किया गया है।)"
        )
    if req.locale == "tanglish":
        return (
            f"Vanakkam {centre.name_en} ({centre.registration_code}),\n"
            f"Service: {svc_label} Certificate\n"
            f"Docs ready: {req.ready_count}/{req.total_count}\n"
            f"Preferred visit: {req.visit_window} (deadline: {req.deadline_window})\n"
            f"Question: {topic}. Operator available-a, official fee Rs {fee} ok-va nu confirm pannunga.\n"
            "(Privacy note: Aadhaar number, OTP, password edhuvum anuppala.)"
        )
    return (
        f"Hello {centre.name_en} ({centre.registration_code}),\n"
        f"Service: {svc_label} Certificate\n"
        f"Checklist readiness: {req.ready_count}/{req.total_count} items ready\n"
        f"Preferred visit: {req.visit_window} (urgency: {req.deadline_window})\n"
        f"Enquiry: {topic}. Please confirm operator availability and standard Rs {fee} charge.\n"
        "(Privacy notice: No Aadhaar/ID numbers, OTPs, or passwords are included.)"
    )


@router.post("/whatsapp/prepare", summary="Build a PII-safe structured WhatsApp message (never auto-sends)")
def prepare_whatsapp(
    request: WhatsAppPrepareRequest,
    db: Session = Depends(get_session),
) -> dict:
    centre = db.get(Centre, request.centre_id)
    if centre is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CENTRE_NOT_FOUND", "message": f"Centre '{request.centre_id}' not found."},
        )
    msg = _format_whatsapp_message(centre, request)
    return {
        "centre_id": centre.id,
        "centre_name_en": centre.name_en,
        "message_text": msg,
        "wa_me_share_url": f"https://wa.me/?text={quote(msg)}",
        "phone_number_stored": False,
        "excluded_fields": ["aadhaar_number", "document_numbers", "otp", "password", "bank_details"],
        "is_simulated": True,
    }


@router.post("/enquiries", summary="Send a PII-scrubbed advance enquiry to the simulated operator inbox")
def create_enquiry(
    request: CreateEnquiryRequest,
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
    scrubbed, pii_detected = scrub_citizen_text(request.message_text)
    now = now_local()
    row = AdvanceEnquiry(
        session_hash=token_hash,
        centre_id=centre.id,
        certificate_type=request.certificate_type,
        checklist_ready_count=request.ready_count,
        checklist_total_count=request.total_count,
        deadline_window=request.deadline_window,
        message_text=scrubbed,
        status="pending",
        is_simulated=True,
        created_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "centre_id": row.centre_id,
        "centre_name_en": centre.name_en,
        "certificate_type": row.certificate_type,
        "checklist_ready_count": row.checklist_ready_count,
        "checklist_total_count": row.checklist_total_count,
        "deadline_window": row.deadline_window,
        "message_text": row.message_text,
        "pii_scrubbed": pii_detected,
        "status": row.status,
        "operator_reply": row.operator_reply,
        "is_simulated": True,
        "created_at": iso(row.created_at),
    }


@router.get("/enquiries", summary="List advance enquiries & operator replies for current anonymous session")
def list_enquiries(
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    token_hash = resolve_session_hash(db, x_session_token)
    rows = (
        db.query(AdvanceEnquiry)
        .filter(AdvanceEnquiry.session_hash == token_hash)
        .order_by(AdvanceEnquiry.created_at.desc())
        .all()
    )
    centres = {c.id: c for c in db.query(Centre).all()}
    return {
        "is_simulated": True,
        "enquiries": [
            {
                "id": r.id,
                "centre_id": r.centre_id,
                "centre_name_en": centres[r.centre_id].name_en if r.centre_id in centres else r.centre_id,
                "certificate_type": r.certificate_type,
                "checklist_ready_count": r.checklist_ready_count,
                "checklist_total_count": r.checklist_total_count,
                "deadline_window": r.deadline_window,
                "message_text": r.message_text,
                "status": r.status,
                "operator_reply": r.operator_reply,
                "replied_at": iso(r.replied_at) if r.replied_at else None,
                "created_at": iso(r.created_at),
                "is_simulated": True,
            }
            for r in rows
        ],
    }
