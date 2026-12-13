from app.core.config import get_settings
from app.core.security import LOCAL_DEMO_OPERATOR_TOKEN


def test_whatsapp_prepare_and_enquiry_operator_reply(client):
    prep = client.post(
        "/api/v1/whatsapp/prepare",
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "locale": "tanglish",
            "ready_count": 4,
            "total_count": 5,
            "question_topic": "Operator irukka? Aadhaar 1234 5678 9012",
        },
    )
    assert prep.status_code == 200
    body = prep.json()
    assert body["phone_number_stored"] is False
    assert "1234 5678 9012" not in body["message_text"]
    assert "wa.me" in body["wa_me_share_url"]

    sess = client.post("/api/v1/sessions", json={"locale": "en"}).json()
    headers = {"X-Session-Token": sess["session_token"]}
    enq = client.post(
        "/api/v1/enquiries",
        headers=headers,
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "ready_count": 4,
            "total_count": 5,
            "message_text": "Visiting 11 AM, phone 9876543210",
        },
    )
    assert enq.status_code == 200
    assert enq.json()["pii_scrubbed"] is True
    assert "9876543210" not in enq.json()["message_text"]

    op_headers = {"X-Operator-Token": LOCAL_DEMO_OPERATOR_TOKEN}
    reply = client.post(
        f"/api/v1/operator/enquiries/{enq.json()['id']}/reply",
        headers=op_headers,
        json={"reply_text": "Counter open till 8 PM, official fee Rs 60."},
    )
    assert reply.status_code == 200
    assert reply.json()["status"] == "replied"


def test_operator_auth_and_live_status_flip(client, monkeypatch):
    # Unauthenticated rejected
    assert client.get("/api/v1/operator/overview").status_code == 401

    # When OPERATOR_TOKEN is set, demo token is rejected (403) and real token works
    monkeypatch.setenv("OPERATOR_TOKEN", "strict-test-token")
    get_settings.cache_clear()
    assert (
        client.get(
            "/api/v1/operator/overview",
            headers={"X-Operator-Token": LOCAL_DEMO_OPERATOR_TOKEN},
        ).status_code
        == 403
    )
    strict_headers = {"X-Operator-Token": "strict-test-token"}
    assert client.get("/api/v1/operator/overview", headers=strict_headers).status_code == 200

    # Flip Mylapore South open -> citizen endpoint reflects operational immediately
    flip = client.post(
        "/api/v1/operator/centres/sim_chn_mylapore_south/status",
        headers=strict_headers,
        json={"operational_status": "operational", "operator_available": True},
    )
    assert flip.status_code == 200
    assert flip.json()["operational_status"] == "operational"
    assert flip.json()["age_minutes"] == 0


def test_feedback_overcharging_and_status_confirm(client):
    fb = client.post(
        "/api/v1/feedback",
        json={
            "centre_id": "sim_chn_adyar_main",
            "report_type": "overcharging",
            "certificate_type": "income",
            "quoted_fee_inr": 150,
            "notes": "Quoted Rs 150 instead of Rs 60",
        },
    )
    assert fb.status_code == 200
    assert fb.json()["overcharge_amount_inr"] == 90

    centres = client.get("/api/v1/centres").json()["centres"]
    adyar = next(c for c in centres if c["id"] == "sim_chn_adyar_main")
    assert adyar["overcharge_flagged"] is True
