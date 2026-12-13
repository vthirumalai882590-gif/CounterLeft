"""PII and credential scrubber applied before any LLM call or personal note save."""

from __future__ import annotations

import re

_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b"), "[ID_REDACTED]"),
    (re.compile(r"\b\d{12}\b"), "[ID_REDACTED]"),
    (re.compile(r"(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)"), "[PHONE_REDACTED]"),
    (re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b"), "[PAN_REDACTED]"),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[EMAIL_REDACTED]"),
    (re.compile(r"(?i)\b(?:otp|pin|password|passcode)\s*[:=\-]?\s*\d{4,8}\b"), "[SECRET_REDACTED]"),
    (re.compile(r"sk-[A-Za-z0-9_\-]{8,}"), "[SECRET_REDACTED]"),
    (re.compile(r"pt_live_[A-Za-z0-9_\-]{4,}"), "[SECRET_REDACTED]"),
)


def scrub_citizen_text(text: str) -> tuple[str, bool]:
    """Strip identity numbers, phone numbers, OTPs, emails, and secrets from text.

    Returns ``(scrubbed_text, pii_detected)``.
    """
    cleaned = text
    detected = False
    for pattern, token in _PATTERNS:
        replaced, count = pattern.subn(token, cleaned)
        if count > 0:
            detected = True
            cleaned = replaced
    return cleaned.strip(), detected
