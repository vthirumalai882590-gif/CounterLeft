from datetime import datetime

from app.core.config import get_settings


def test_health_ok(client):
    response = client.get("/api/v1/meta/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "counterslot-api"
    assert body["timezone"] == "Asia/Kolkata"


def test_health_declares_guardrails(client):
    disclosures = client.get("/api/v1/meta/health").json()["disclosures"]
    assert disclosures["government_integration"] is False
    assert disclosures["ai_generates_requirements"] is False
    assert disclosures["stores_identity_documents"] is False
    assert disclosures["simulated_data"] is True


def test_health_reports_rules_engine_ready(client):
    """M1 initialises the rule engine, so health must say so -- and must not claim
    verified content that does not exist."""
    checks = client.get("/api/v1/meta/health").json()["checks"]
    assert checks["rules_engine"] == "ready"
    assert checks["rulesets_loaded"] == 3
    assert checks["rules_verified"] == 0
    assert checks["rules_errors"] == 0
    assert checks["bundle_digest"].startswith("sha256:")
    assert checks["database"] == "ready"


def test_health_uses_ist_offset(client):
    checked_at = client.get("/api/v1/meta/health").json()["checked_at"]
    offset = datetime.fromisoformat(checked_at).utcoffset()
    assert offset is not None
    assert offset.total_seconds() == 19800  # +05:30


def test_health_never_leaks_credentials(client):
    settings = get_settings()
    body = client.get("/api/v1/meta/health").text
    if settings.adaption_api_key is not None:
        assert settings.adaption_api_key.get_secret_value() not in body
    if settings.operator_token is not None:
        assert settings.operator_token.get_secret_value() not in body
