"""Adaption API adapter (Chat Completions with reasoning_effort='none' + Responses fallback).

Strictly bounded upstream of the deterministic rules engine:
1. ``extract_profile_via_adaption`` extracts ONLY closed-vocabulary profile fields and
   certificate types from PII-scrubbed citizen input. Any unrecognized field or enum
   value returned by the model is dropped silently.
2. ``explain_checklist_via_adaption`` generates a concise, plain-language summary in the
   citizen's preferred language from an already-computed deterministic checklist.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass

from app.core.config import get_settings
from app.core.logging import get_logger, log_event
from app.domain.enums import (
    ApplicantType,
    CertificateType,
    Community,
    IncomeBand,
    NativityClaim,
    Occupation,
    Purpose,
    ResidencyDuration,
)
from app.domain.profile import Profile
from app.rules.catalog import DocumentCatalog

log = get_logger(__name__)

_THINK_BLOCK = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_CODE_FENCE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL | re.IGNORECASE)

_EXTRACT_INSTRUCTIONS = """You are an intake parser for CounterSlot AI (Tamil Nadu citizen certificates).
Your ONLY job is to map the citizen's message (Tamil, English, Hindi, or Tanglish) into closed-vocabulary enum fields.
NEVER invent document requirements, never ask for Aadhaar/ID numbers/OTPs/phones, and NEVER guess values not implied by the text (use null when unknown).

Return ONLY valid JSON with these exact keys:
{
  "certificate_types": ["income" | "community" | "nativity"],
  "applicant_type": "self" | "family_member" | "other" | null,
  "occupation": "salaried_private" | "salaried_government" | "self_employed" | "daily_wage" | "agriculture" | "student" | "unemployed" | "retired" | "other" | null,
  "income_band": "below_1l" | "band_1l_2_5l" | "band_2_5l_5l" | "above_5l" | null,
  "community": "bc" | "bcm" | "mbc" | "dnc" | "sc" | "sca" | "st" | "other" | null,
  "nativity_claim": "born_in_tamil_nadu" | "born_outside_tamil_nadu" | "moved_to_tamil_nadu" | null,
  "residency_duration": "since_birth" | "over_10_years" | "years_5_10" | "under_5_years" | null,
  "purpose": "education" | "employment" | "welfare_scheme" | "bank_or_loan" | "other" | null,
  "documents_held": ["aadhaar" | "ration_card" | "voter_id" | "pan_card" | "salary_slip" | "bank_statement" | "form_16" | "patta" | "chitta" | "rental_agreement" | "self_declaration" | "birth_certificate" | "school_certificate" | "transfer_certificate" | "community_certificate" | "nativity_certificate" | "photo" | "parent_community_certificate" | "employer_certificate" | "utility_bill" | "property_tax_receipt" | "mark_sheet" | "bonafide_certificate"],
  "detected_language": "en" | "ta" | "hi" | "tanglish",
  "plain_summary": "1-2 short friendly sentences in the target locale confirming what was understood and reminding the user to check the editable chips. Do not list mandatory documents."
}"""

_EXPLAIN_INSTRUCTIONS = """You are a helpful civic guide for CounterSlot AI in Tamil Nadu.
Explain the ALREADY-COMPUTED deterministic certificate checklist and application steps in plain, reassuring language for the requested locale (en, ta, hi, or tanglish).
Rules you MUST obey:
1. Mention ONLY documents present in the provided JSON checklist. NEVER invent or add any new document requirement.
2. Remind the citizen that official fee is Rs 60 (both online CAN portal and e-Sevai centre) and Revenue processing (VAO -> RI -> Tahsildar) typically takes 7-15 working days.
3. Keep the explanation concise (3 to 4 short sentences) and easy to read aloud."""


@dataclass(frozen=True)
class AdaptionExtractionOutcome:
    certificate_types: tuple[CertificateType, ...]
    profile: Profile
    detected_language: str
    plain_summary: str
    model: str


def _extract_json_object(raw: str) -> dict:
    cleaned = _THINK_BLOCK.sub("", raw).strip()
    fence = _CODE_FENCE.search(cleaned)
    if fence:
        cleaned = fence.group(1).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("No JSON object found in Adaption output")
    return json.loads(cleaned[start : end + 1])


def _coerce_enum(enum_cls, value):
    if value is None or not isinstance(value, str):
        return None
    try:
        return enum_cls(value.strip().lower())
    except ValueError:
        return None


def _build_client():
    import adaption

    settings = get_settings()
    if settings.adaption_api_key is None:
        raise RuntimeError("ADAPTION_API_KEY not configured")
    timeout_sec = max(settings.llm_timeout_seconds, 15.0)
    kwargs: dict = {
        "api_key": settings.adaption_api_key.get_secret_value(),
        "timeout": timeout_sec,
        "max_retries": 1,
    }
    if settings.adaption_base_url:
        kwargs["base_url"] = settings.adaption_base_url
    return adaption.Adaption(**kwargs), settings.adaption_model, timeout_sec


def _invoke_adaption_text(
    *,
    client,
    model: str,
    timeout_sec: float,
    instructions: str,
    prompt: str,
    json_mode: bool,
    max_tokens: int,
    temperature: float,
) -> str:
    if hasattr(client, "chat") and hasattr(client.chat, "completions"):
        kwargs: dict = {
            "model": model,
            "messages": [
                {"role": "system", "content": instructions},
                {"role": "user", "content": prompt},
            ],
            "reasoning_effort": "none",
            "store": False,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "timeout": timeout_sec,
        }
        if json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        completion = client.chat.completions.create(**kwargs)
        return (completion.choices[0].message.content or "") if completion.choices else ""

    response = client.responses.create(
        model=model,
        instructions=instructions,
        input=prompt,
        store=False,
        temperature=temperature,
        max_output_tokens=max(max_tokens, 1600),
        timeout=max(timeout_sec, 25.0),
    )
    return response.output_text or ""


def extract_profile_via_adaption(
    *,
    scrubbed_text: str,
    target_locale: str,
    catalog: DocumentCatalog,
    client_override=None,
) -> AdaptionExtractionOutcome:
    if client_override is not None:
        client = client_override
        model = get_settings().adaption_model
        timeout_sec = max(get_settings().llm_timeout_seconds, 15.0)
    else:
        client, model, timeout_sec = _build_client()

    prompt = f"Target explanation locale: {target_locale}\nCitizen text (PII scrubbed): {scrubbed_text}"
    raw_output = _invoke_adaption_text(
        client=client,
        model=model,
        timeout_sec=timeout_sec,
        instructions=_EXTRACT_INSTRUCTIONS,
        prompt=prompt,
        json_mode=True,
        max_tokens=500,
        temperature=0.1,
    )
    payload = _extract_json_object(raw_output)

    raw_certs = payload.get("certificate_types") or []
    certs: list[CertificateType] = []
    if isinstance(raw_certs, list):
        for item in raw_certs:
            c = _coerce_enum(CertificateType, item)
            if c is not None and c not in certs:
                certs.append(c)
    if not certs:
        certs = [CertificateType.INCOME]

    raw_docs = payload.get("documents_held") or []
    docs_held: list[str] = []
    if isinstance(raw_docs, list):
        for doc in raw_docs:
            if isinstance(doc, str) and doc in catalog and doc not in docs_held:
                docs_held.append(doc)

    profile = Profile(
        applicant_type=_coerce_enum(ApplicantType, payload.get("applicant_type")) or ApplicantType.SELF,
        occupation=_coerce_enum(Occupation, payload.get("occupation")),
        income_band=_coerce_enum(IncomeBand, payload.get("income_band")),
        community=_coerce_enum(Community, payload.get("community")),
        nativity_claim=_coerce_enum(NativityClaim, payload.get("nativity_claim")),
        residency_duration=_coerce_enum(ResidencyDuration, payload.get("residency_duration")),
        purpose=_coerce_enum(Purpose, payload.get("purpose")),
        documents_held=tuple(docs_held),
    )

    detected_lang = payload.get("detected_language")
    if detected_lang not in ("en", "ta", "hi", "tanglish"):
        detected_lang = target_locale

    summary = payload.get("plain_summary")
    if not isinstance(summary, str) or not summary.strip():
        summary = "Prefilled your profile from your description. Please confirm or edit the chips."

    log_event(log, "adaption_intake_extracted", model=model, cert_count=len(certs))
    return AdaptionExtractionOutcome(
        certificate_types=tuple(certs),
        profile=profile,
        detected_language=detected_lang,
        plain_summary=summary.strip(),
        model=model,
    )


def explain_checklist_via_adaption(
    *,
    locale: str,
    checklist_payload: dict,
    client_override=None,
) -> tuple[str, str]:
    if client_override is not None:
        client = client_override
        model = get_settings().adaption_model
        timeout_sec = max(get_settings().llm_timeout_seconds, 15.0)
    else:
        client, model, timeout_sec = _build_client()

    prompt = (
        f"Target locale: {locale}\n"
        f"Deterministic checklist JSON:\n{json.dumps(checklist_payload, ensure_ascii=False)}"
    )
    raw_output = _invoke_adaption_text(
        client=client,
        model=model,
        timeout_sec=timeout_sec,
        instructions=_EXPLAIN_INSTRUCTIONS,
        prompt=prompt,
        json_mode=False,
        max_tokens=450,
        temperature=0.2,
    )
    text = _THINK_BLOCK.sub("", raw_output).strip()
    if not text:
        raise ValueError("Empty explanation from Adaption API")
    log_event(log, "adaption_checklist_explained", model=model, locale=locale)
    return text, model
