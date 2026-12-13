import logging

from app.core.logging import RedactingFormatter, is_forbidden_field
from app.core.security import REDACTED


def _format(message: str, fields: dict | None = None) -> str:
    record = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg=message,
        args=None,
        exc_info=None,
    )
    if fields is not None:
        record.fields = fields
    return RedactingFormatter().format(record)


def test_structured_fields_never_leak_credentials_or_citizen_text():
    out = _format(
        "startup",
        {
            "api_key": "pt_live_example_value",
            "citizen_text": "enakku income certificate venum",
            "llm_configured": True,
        },
    )
    assert "pt_live_example_value" not in out
    assert "income certificate" not in out
    assert "llm_configured" in out
    assert REDACTED in out


def test_message_patterns_are_scrubbed():
    out = _format("calling upstream with api_key=pt_live_abc123 and 1234 5678 9012")
    assert "pt_live_abc123" not in out
    assert "1234 5678 9012" not in out


def test_forbidden_field_detection():
    assert is_forbidden_field("adaption_api_key") is True
    assert is_forbidden_field("citizen_text") is True
    assert is_forbidden_field("prompt") is True
    assert is_forbidden_field("llm_configured") is False
    assert is_forbidden_field("rulesets_loaded") is False
