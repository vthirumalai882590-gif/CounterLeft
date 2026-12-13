"""Orchestration between Adaption Responses API and deterministic lexicon fallback."""

from __future__ import annotations

from app.core.config import get_settings
from app.core.logging import get_logger, log_event
from app.domain.enums import CertificateType
from app.domain.profile import Profile
from app.llm.adaption_client import explain_checklist_via_adaption, extract_profile_via_adaption
from app.llm.lexicon import extract_with_lexicon, fallback_summary
from app.llm.scrub import scrub_citizen_text
from app.rules.loader import get_repository

log = get_logger(__name__)

AI_INTAKE_DISCLAIMER = (
    "AI prefilled editable circumstance fields only. Document requirements come strictly from "
    "the deterministic rules engine."
)


def run_intake_extraction(
    *,
    raw_text: str,
    locale: str = "en",
    client_override=None,
) -> dict:
    scrubbed, pii_detected = scrub_citizen_text(raw_text)
    repo = get_repository()
    settings = get_settings()

    if settings.llm_configured or client_override is not None:
        try:
            outcome = extract_profile_via_adaption(
                scrubbed_text=scrubbed,
                target_locale=locale,
                catalog=repo.catalog,
                client_override=client_override,
            )
            return {
                "certificate_types": [c.value for c in outcome.certificate_types],
                "profile": outcome.profile.model_dump(mode="json"),
                "detected_language": outcome.detected_language,
                "plain_summary": outcome.plain_summary,
                "provider": "adaption",
                "model": outcome.model,
                "pii_scrubbed": pii_detected,
                "ai_generates_requirements": False,
                "disclaimer": AI_INTAKE_DISCLAIMER,
            }
        except Exception as exc:
            log_event(
                log,
                "adaption_intake_fallback",
                reason=type(exc).__name__,
            )

    certs, profile, detected_lang = extract_with_lexicon(scrubbed)
    return {
        "certificate_types": [c.value for c in certs],
        "profile": profile.model_dump(mode="json"),
        "detected_language": detected_lang,
        "plain_summary": fallback_summary(locale, certs),
        "provider": "lexicon_fallback",
        "model": "deterministic-lexicon",
        "pii_scrubbed": pii_detected,
        "ai_generates_requirements": False,
        "disclaimer": AI_INTAKE_DISCLAIMER,
    }


def _deterministic_explanation(locale: str, compact: dict) -> str:
    certs = ", ".join(compact.get("certificates", [])) or "certificate"
    req_count = compact.get("required_count", 0)
    group_count = compact.get("group_count", 0)
    uncertain_count = compact.get("uncertain_count", 0)

    if locale == "ta":
        return (
            f"{certs} விண்ணப்பத்திற்கு {req_count} கட்டாய ஆவணங்கள் மற்றும் {group_count} மாற்று ஆவணத் தொகுப்புகள் தேவை. "
            f"இன்னும் {uncertain_count} கேள்விகள் பதிலளிக்கப்பட உள்ளன. "
            "அதிகாரப்பூர்வ கட்டணம் ரூ. 60; VAO -> RI -> தாசில்தார் சரிபார்ப்புக்கு 7-15 வேலை நாட்கள் ஆகும்."
        )
    if locale == "hi":
        return (
            f"{certs} आवेदन के लिए {req_count} आवश्यक दस्तावेज़ और {group_count} वैकल्पिक समूह चाहिए, "
            f"और {uncertain_count} प्रश्न शेष हैं। "
            "आधिकारिक शुल्क ₹60 है और VAO -> RI -> तहसीलदार जांच में 7-15 कार्य दिवस लगते हैं।"
        )
    if locale == "tanglish":
        return (
            f"{certs} apply panna {req_count} mandatory docs, {group_count} alternative groups thevai; "
            f"{uncertain_count} questions innum answer pannanum. "
            "Official fee Rs 60; VAO -> RI -> Tahsildar verification-ku 7-15 working days aagum."
        )
    return (
        f"For {certs}, the rules engine lists {req_count} core item(s) and {group_count} "
        f"alternative proof group(s), with {uncertain_count} clarification question(s) remaining. "
        "Official e-Sevai fee is Rs 60, and Revenue verification (VAO -> RI -> Tahsildar) "
        "typically takes 7-15 working days."
    )


def run_checklist_explanation(
    *,
    locale: str,
    results: list[dict],
    client_override=None,
) -> dict:
    certificates = [r.get("certificate_type") for r in results if r.get("certificate_type")]
    required_names = [
        item.get("name_en")
        for r in results
        for item in r.get("requirements", [])
        if item.get("group_id") is None
    ]
    group_summary = [
        {"group": g.get("group_id"), "any_of": g.get("any_of"), "satisfied": g.get("satisfied_by_profile")}
        for r in results
        for g in r.get("groups", [])
    ]
    uncertain_names = [
        item.get("name_en")
        for r in results
        for item in r.get("uncertain_requirements", [])
    ]
    compact = {
        "certificates": certificates,
        "required_documents": required_names,
        "required_count": len(required_names),
        "alternative_groups": group_summary,
        "group_count": len(group_summary),
        "uncertain_documents": uncertain_names,
        "uncertain_count": len(uncertain_names),
    }

    settings = get_settings()
    if settings.llm_configured or client_override is not None:
        try:
            text, model = explain_checklist_via_adaption(
                locale=locale,
                checklist_payload=compact,
                client_override=client_override,
            )
            return {
                "explanation": text,
                "provider": "adaption",
                "model": model,
                "ai_generates_requirements": False,
            }
        except Exception as exc:
            log_event(log, "adaption_explain_fallback", reason=type(exc).__name__)

    return {
        "explanation": _deterministic_explanation(locale, compact),
        "provider": "template_fallback",
        "model": "deterministic-template",
        "ai_generates_requirements": False,
    }
