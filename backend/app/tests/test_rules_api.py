from app.core.config import get_settings


def test_rulesets_and_catalog_endpoints(client):
    resp = client.get("/api/v1/rulesets")
    assert resp.status_code == 200
    body = resp.json()
    assert body["validation"]["ok"] is True
    assert len(body["packs"]) == 3
    assert all(p["verified"] is False for p in body["packs"])

    detail = client.get("/api/v1/rulesets/income/2026.1")
    assert detail.status_code == 200
    assert detail.json()["certificate_type"] == "income"
    assert len(detail.json()["citations"]) >= 1

    docs = client.get("/api/v1/documents")
    assert docs.status_code == 200
    assert len(docs.json()["documents"]) >= 18

    sources = client.get("/api/v1/sources")
    assert sources.status_code == 200
    assert len(sources.json()["sources"]) >= 3


def test_preview_refuses_draft_by_default_and_evaluates_with_allow_draft(client):
    strict = client.post(
        "/api/v1/checklists/preview",
        json={"certificate_types": ["income"], "profile": {"applicant_type": "self"}},
    )
    assert strict.status_code == 200
    strict_res = strict.json()["results"][0]
    assert strict_res["status"] == "no_verified_rules"
    assert strict_res["requirements"] == []

    draft = client.post(
        "/api/v1/checklists/preview",
        json={
            "certificate_types": ["income"],
            "allow_draft": True,
            "profile": {"applicant_type": "self", "occupation": "daily_wage"},
        },
    )
    assert draft.status_code == 200
    res = draft.json()["results"][0]
    assert res["status"] == "ok"
    assert res["disclosures"]["verified_rules"] is False
    assert res["disclosures"]["ai_generated_requirements"] is False
    assert any(item["document_id"] == "aadhaar" for item in res["requirements"])


def test_synthetic_forbidden_without_env_flag(client, monkeypatch):
    monkeypatch.setenv("ALLOW_SYNTHETIC_RULES", "0")
    get_settings.cache_clear()
    resp = client.post(
        "/api/v1/checklists/preview",
        json={"certificate_types": ["income"], "allow_synthetic": True},
    )
    assert resp.status_code == 403
    assert resp.json()["detail"]["code"] == "SYNTHETIC_RULES_FORBIDDEN"

    monkeypatch.setenv("ALLOW_SYNTHETIC_RULES", "1")
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()
    ok = client.post(
        "/api/v1/checklists/preview",
        json={
            "certificate_types": ["income"],
            "allow_synthetic": True,
            "profile": {"occupation": "daily_wage"},
        },
    )
    assert ok.status_code == 200
    assert ok.json()["results"][0]["disclosures"]["synthetic_rules"] is True
