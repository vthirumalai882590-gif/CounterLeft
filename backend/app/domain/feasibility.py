"""Deterministic online application feasibility evaluator.

Pure domain logic (no LLM, no network, no clock). Evaluates whether a citizen can apply
independently on the official Tamil Nadu e-Sevai citizen portal, or whether visiting a
participating e-Sevai centre is recommended. Never collects CAN numbers, Aadhaar numbers,
OTPs, or phone numbers -- only boolean readiness answers.
"""

from __future__ import annotations

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.domain.checklist import EvaluationResult
from app.domain.enums import CertificateType


class FeasibilityVerdict(StrEnum):
    ONLINE_ELIGIBLE = "online_eligible"
    ASSISTED_CENTRE_RECOMMENDED = "assisted_centre_recommended"
    PREPARE_DOCUMENTS_FIRST = "prepare_documents_first"
    NEEDS_DETAILS = "needs_details"


class FeasibilityInput(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    has_can_number: bool | None = None
    has_aadhaar_mobile_otp: bool | None = None
    can_scan_upload_docs: bool | None = None
    has_digital_payment: bool | None = None
    preferred_assistance: Literal["self_online", "esevai_centre", "unsure"] = "unsure"


class FeasibilityCheckItem(BaseModel):
    model_config = ConfigDict(frozen=True)

    key: str
    status: Literal["pass", "fail", "unknown"]
    detail_en: str
    detail_ta: str


class FeasibilityAssessment(BaseModel):
    model_config = ConfigDict(frozen=True)

    verdict: FeasibilityVerdict
    portal_url: str = "https://www.tnesevai.tn.gov.in/"
    official_fee_inr: int = 60
    govt_processing_timeline: str = "7 to 15 working days (VAO -> RI -> Tahsildar)"
    physical_verification_note: str
    missing_mandatory_docs: tuple[str, ...] = ()
    unsatisfied_groups: tuple[str, ...] = ()
    unresolved_questions_count: int = 0
    checks: tuple[FeasibilityCheckItem, ...] = ()
    blockers: tuple[str, ...] = ()
    next_step_en: str
    next_step_ta: str


def evaluate_feasibility(
    *,
    inputs: FeasibilityInput,
    documents_held: tuple[str, ...],
    evaluations: tuple[EvaluationResult, ...],
    certificate_types: tuple[CertificateType, ...],
) -> FeasibilityAssessment:
    held = set(documents_held)
    missing_mandatory: list[str] = []
    unsatisfied_groups: list[str] = []
    unresolved_count = 0

    for result in evaluations:
        unresolved_count += len(result.questions)
        for item in result.requirements:
            if item.group_id is None and item.document_id not in held:
                if item.document_id not in missing_mandatory:
                    missing_mandatory.append(item.document_id)
        for group in result.groups:
            if group.required_members and not group.satisfied_by_profile:
                if group.group_id not in unsatisfied_groups:
                    unsatisfied_groups.append(group.group_id)

    checks: list[FeasibilityCheckItem] = []
    blockers: list[str] = []

    def _bool_status(val: bool | None) -> Literal["pass", "fail", "unknown"]:
        if val is True:
            return "pass"
        if val is False:
            return "fail"
        return "unknown"

    can_status = _bool_status(inputs.has_can_number)
    checks.append(
        FeasibilityCheckItem(
            key="can_registration",
            status=can_status,
            detail_en="Citizen Access Number (CAN) registered on TN e-Sevai (needed before online filing).",
            detail_ta="TN e-Sevai-யில் CAN பதிவு (ஆன்லைன் விண்ணப்பத்திற்கு முன் அவசியம்).",
        )
    )
    if can_status == "fail":
        blockers.append("No CAN registration yet (an e-Sevai operator can register your CAN at the counter).")

    otp_status = _bool_status(inputs.has_aadhaar_mobile_otp)
    checks.append(
        FeasibilityCheckItem(
            key="mobile_otp",
            status=otp_status,
            detail_en="Access to mobile number linked with Aadhaar/CAN for OTP sign-in.",
            detail_ta="OTP உள்நுழைவுக்காக ஆதார்/CAN உடன் இணைக்கப்பட்ட கைபேசி எண் அணுகல்.",
        )
    )
    if otp_status == "fail":
        blockers.append("No OTP access on linked mobile; assisted biometric/counter verification at a centre is recommended.")

    scan_status = _bool_status(inputs.can_scan_upload_docs)
    checks.append(
        FeasibilityCheckItem(
            key="document_scan",
            status=scan_status,
            detail_en="Ability to scan/resize photo (< 200 KB) and supporting documents to PDF.",
            detail_ta="புகைப்படம் (< 200 KB) மற்றும் ஆவணங்களை PDF ஆக ஸ்கேன் செய்து பதிவேற்றும் வசதி.",
        )
    )
    if scan_status == "fail":
        blockers.append("Scanner/document sizing (< 200 KB) unavailable; e-Sevai centre handles scanning and upload.")

    pay_status = _bool_status(inputs.has_digital_payment)
    checks.append(
        FeasibilityCheckItem(
            key="digital_payment",
            status=pay_status,
            detail_en="UPI / netbanking / card available to pay the Rs 60 portal service charge.",
            detail_ta="ரூ. 60 இணையதள கட்டணம் செலுத்த UPI / வங்கி வசதி.",
        )
    )
    if pay_status == "fail":
        blockers.append("Digital payment unavailable; cash/counter payment can be done at an e-Sevai centre.")

    docs_ready = len(missing_mandatory) == 0 and len(unsatisfied_groups) == 0
    docs_status: Literal["pass", "fail", "unknown"] = (
        "unknown" if not evaluations else ("pass" if docs_ready else "fail")
    )
    checks.append(
        FeasibilityCheckItem(
            key="supporting_documents",
            status=docs_status,
            detail_en=(
                "All evaluated required documents & alternative groups marked as held."
                if docs_ready
                else f"Missing {len(missing_mandatory)} core item(s) and {len(unsatisfied_groups)} alternative group(s)."
            ),
            detail_ta=(
                "தேவையான அனைத்து ஆவணங்களும் கைவசம் உள்ளன."
                if docs_ready
                else "சில தேவையான ஆவணங்கள் இன்னும் தயாராகவில்லை."
            ),
        )
    )
    if not docs_ready and evaluations:
        blockers.append("Some required or alternative-group documents are not yet checked as held.")

    if unresolved_count > 0:
        blockers.append(f"{unresolved_count} circumstance question(s) still unanswered in your profile.")

    has_any_digital_fail = any(
        val is False
        for val in (
            inputs.has_can_number,
            inputs.has_aadhaar_mobile_otp,
            inputs.can_scan_upload_docs,
            inputs.has_digital_payment,
        )
    )
    all_digital_pass = all(
        val is True
        for val in (
            inputs.has_can_number,
            inputs.has_aadhaar_mobile_otp,
            inputs.can_scan_upload_docs,
            inputs.has_digital_payment,
        )
    )

    if not docs_ready and evaluations:
        verdict = FeasibilityVerdict.PREPARE_DOCUMENTS_FIRST
        next_en = (
            "Gather the unchecked documents in your checklist first so you avoid a wasted trip "
            "or incomplete online submission."
        )
        next_ta = (
            "வீண் பயணத்தைத் தவிர்க்க முதலில் பட்டியலில் விடுபட்ட ஆவணங்களைத் தயார் செய்யுங்கள்."
        )
    elif inputs.preferred_assistance == "esevai_centre" or has_any_digital_fail:
        verdict = FeasibilityVerdict.ASSISTED_CENTRE_RECOMMENDED
        next_en = (
            "Visit a participating e-Sevai centre with confirmed operator availability. "
            "The operator can handle CAN lookup/registration, scanning, and submission (official fee Rs 60)."
        )
        next_ta = (
            "ஆபரேட்டர் இருக்கும் அருகிலுள்ள இ-சேவை மையத்திற்குச் செல்லுங்கள். CAN பதிவு, ஸ்கேன் மற்றும் விண்ணப்பத்தை ஆபரேட்டர் செய்வார் (அதிகாரப்பூர்வ கட்டணம் ரூ. 60)."
        )
    elif all_digital_pass and docs_ready and unresolved_count == 0:
        verdict = FeasibilityVerdict.ONLINE_ELIGIBLE
        next_en = (
            "You appear ready to apply independently on tnesevai.tn.gov.in using your CAN and mobile OTP "
            "(standard charge Rs 60). Keep originals handy for VAO/RI verification."
        )
        next_ta = (
            "உங்கள் CAN மற்றும் கைபேசி OTP மூலம் tnesevai.tn.gov.in இணையதளத்தில் நீங்களே விண்ணப்பிக்கலாம் (கட்டணம் ரூ. 60)."
        )
    else:
        verdict = FeasibilityVerdict.NEEDS_DETAILS
        next_en = (
            "Answer the remaining online-readiness toggles (CAN, mobile OTP, scanning, payment) "
            "and profile questions to confirm whether online self-filing or a centre visit suits you best."
        )
        next_ta = (
            "ஆன்லைன் அல்லது மைய விண்ணப்பம் எது சிறந்தது என்பதை உறுதிப்படுத்த CAN, OTP மற்றும் ஸ்கேன் விவரங்களைத் தேர்ந்தெடுக்கவும்."
        )

    physical_note = (
        "Mandatory field verification by the Village Administrative Officer (VAO) / Revenue Inspector (RI) "
        "may apply for "
        + ", ".join(c.value for c in certificate_types)
        + " certificates even when submitted online; keep original documents ready."
    )

    return FeasibilityAssessment(
        verdict=verdict,
        physical_verification_note=physical_note,
        missing_mandatory_docs=tuple(missing_mandatory),
        unsatisfied_groups=tuple(unsatisfied_groups),
        unresolved_questions_count=unresolved_count,
        checks=tuple(checks),
        blockers=tuple(blockers),
        next_step_en=next_en,
        next_step_ta=next_ta,
    )
