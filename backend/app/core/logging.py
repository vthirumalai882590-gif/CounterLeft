"""Structured logging that cannot leak credentials or citizen input.

Two independent guards:

1. Field denylist - any structured field whose name looks like a credential or like
   free-text input is replaced wholesale, so a caller cannot accidentally log a request
   body, a prompt or an API key.
2. Pattern scrub - credential-shaped substrings are removed from the rendered message
   itself, in case a value is interpolated into the message string.

Citizen free text is never logged by policy; the denylist makes that mechanical.
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Mapping
from typing import Any

from app.core.security import REDACTED

_FORBIDDEN_FIELD_PARTS = (
    "key",
    "token",
    "secret",
    "password",
    "authorization",
    "text",
    "input",
    "query",
    "prompt",
    "body",
    "content",
    "request",
)

_SECRET_PATTERNS = (
    re.compile(r"pt_live_[A-Za-z0-9_\-]{4,}"),
    re.compile(r"sk-[A-Za-z0-9_\-]{8,}"),
    re.compile(r"(?i)\b(api[_-]?key|access[_-]?token|password|secret)\b\s*[=:]\s*\S+"),
    re.compile(r"\b\d{4}\s?\d{4}\s?\d{4}\b"),   # Aadhaar-shaped digit groups
    re.compile(r"\b\d{12}\b"),
)


def scrub_text(value: str) -> str:
    cleaned = value
    for pattern in _SECRET_PATTERNS:
        cleaned = pattern.sub(REDACTED, cleaned)
    return cleaned


def is_forbidden_field(name: str) -> bool:
    lowered = name.lower()
    return any(part in lowered for part in _FORBIDDEN_FIELD_PARTS)


def safe_fields(fields: Mapping[str, Any]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for name, value in fields.items():
        if is_forbidden_field(name):
            result[name] = REDACTED
        elif isinstance(value, str):
            result[name] = scrub_text(value)
        else:
            result[name] = value
    return result


class RedactingFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "level": record.levelname,
            "logger": record.name,
            "message": scrub_text(record.getMessage()),
        }
        fields = getattr(record, "fields", None)
        if isinstance(fields, Mapping):
            payload["data"] = safe_fields(fields)
        return json.dumps(payload, default=str, ensure_ascii=False)


def configure_logging(level: int = logging.INFO) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(RedactingFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)


def log_event(logger: logging.Logger, event: str, /, level: int = logging.INFO, **fields: Any) -> None:
    """Log an event with structured fields that pass through the redaction guards."""
    logger.log(level, event, extra={"fields": fields})
