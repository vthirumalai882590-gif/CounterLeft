from app.core.security import LOCAL_DEMO_OPERATOR_TOKEN
from app.db.models import CitizenSession


def test_centres_list_and_freshness_provenance(client):
    resp = client.get("/api/v1/centres")
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_simulated"] is True
    centres = {c["id"]: c for c in body["centres"]}

    # Stale > 60 min check-in must automatically resolve to unconfirmed
    tnagar = centres["sim_chn_tnagar_stale"]
    assert tnagar["operational_status"] == "unconfirmed"
    assert tnagar["freshness"] == "stale"
    assert tnagar["age_minutes"] >= 60
    assert tnagar["overcharge_flagged"] is True

    # Independently verified open centre
    santhome = centres["sim_chn_santhome_verified"]
    assert santhome["operational_status"] == "operational"
    assert santhome["status_source"] == "independently_verified"
    assert santhome["is_simulated"] is True

    # Unavailable centre
    mylapore = centres["sim_chn_mylapore_south"]
    assert mylapore["operational_status"] == "unavailable"


def test_recommendations_rank_open_in_jurisdiction_first(client):
    resp = client.post(
        "/api/v1/centres/recommend",
        json={
            "certificate_types": ["income"],
            "citizen_taluk": "Mylapore",
            "queue_mode": "appointment",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["portal_outage"] is False
    top = body["centres"][0]
    assert top["id"] == "sim_chn_santhome_verified"
    assert top["recommended"] is True
    assert any("jurisdiction" in r.lower() for r in top["reasons"])


def test_recheck_before_leaving_and_shared_portal_outage(client):
    # Open verified centre with upcoming slot and complete docs -> ready_to_leave
    go = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "planned_visit_hhmm": "10:30",
            "planned_day": "tomorrow",
            "docs_ready": True,
            "rules_verified": False,
        },
    )
    assert go.status_code == 200
    go_body = go.json()
    assert go_body["verdict"] == "go_ahead"
    assert go_body["decision_code"] == "ready_to_leave"
    assert go_body["unconditional_recommendation"] is False
    assert "recommended_departure_iso" in go_body["timing"]

    # Incomplete documents must NEVER allow go_ahead / ready_to_leave
    incomplete_docs = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "planned_visit_hhmm": "10:30",
            "planned_day": "tomorrow",
            "docs_ready": False,
            "missing_docs_count": 2,
            "unresolved_questions_count": 1,
        },
    )
    assert incomplete_docs.status_code == 200
    assert incomplete_docs.json()["verdict"] == "do_not_leave_yet"
    assert incomplete_docs.json()["decision_code"] == "prepare_documents_first"

    # Past / unreachable slot today -> reschedule_visit
    missed = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "planned_visit_hhmm": "00:05",
            "planned_day": "today",
            "docs_ready": True,
        },
    )
    assert missed.status_code == 200
    assert missed.json()["verdict"] == "do_not_leave_yet"
    assert missed.json()["decision_code"] == "reschedule_visit"
    assert missed.json()["timing"]["cannot_reach_on_time"] is True

    # Out-of-jurisdiction centre -> choose_another_centre
    out_juris = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_cgl_tambaram_outjuris",
            "certificate_type": "income",
            "citizen_taluk": "Mylapore",
            "planned_visit_hhmm": "10:30",
            "planned_day": "tomorrow",
            "docs_ready": True,
        },
    )
    assert out_juris.status_code == 200
    assert out_juris.json()["verdict"] == "do_not_leave_yet"
    assert out_juris.json()["decision_code"] == "choose_another_centre"

    # Unavailable centre -> do_not_leave_yet + non-empty alternatives
    stop = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_chn_mylapore_south",
            "certificate_type": "income",
            "planned_visit_hhmm": "10:30",
            "planned_day": "tomorrow",
            "docs_ready": True,
        },
    )
    assert stop.status_code == 200
    assert stop.json()["verdict"] == "do_not_leave_yet"
    assert stop.json()["decision_code"] == "choose_another_centre"
    assert len(stop.json()["alternatives"]) >= 1

    # Stale unconfirmed centre -> call_before_travelling / confirm_centre_availability
    caution = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_chn_tnagar_stale",
            "certificate_type": "income",
            "planned_visit_hhmm": "10:30",
            "planned_day": "tomorrow",
            "docs_ready": True,
        },
    )
    assert caution.status_code == 200
    assert caution.json()["verdict"] == "call_before_travelling"
    assert caution.json()["decision_code"] == "confirm_centre_availability"
    assert caution.json()["display_status"] == "outdated"

    # Trigger shared portal outage -> suppresses redirection to other centres!
    op_headers = {"X-Operator-Token": LOCAL_DEMO_OPERATOR_TOKEN}
    assert client.post("/api/v1/operator/scenarios/portal_outage", headers=op_headers).status_code == 200

    outage_recheck = client.post(
        "/api/v1/recheck",
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "planned_visit_hhmm": "10:30",
            "planned_day": "tomorrow",
            "docs_ready": True,
        },
    )
    assert outage_recheck.status_code == 200
    outage_body = outage_recheck.json()
    assert outage_body["verdict"] == "do_not_leave_yet"
    assert outage_body["decision_code"] == "reschedule_visit"
    assert outage_body["suppress_redirection"] is True
    assert outage_body["alternatives"] == []
    assert client.post("/api/v1/operator/scenarios/portal_restore", headers=op_headers).status_code == 200


def test_session_stores_hash_only_and_appointments_flow(client):
    sess_resp = client.post("/api/v1/sessions", json={"locale": "tanglish", "family_assisted": True})
    assert sess_resp.status_code == 200
    token = sess_resp.json()["session_token"]
    assert sess_resp.json()["stores_pii"] is False

    # Verify DB never stores raw token
    from app.db.session import get_engine
    from sqlalchemy.orm import Session

    with Session(get_engine()) as db:
        rows = db.query(CitizenSession).all()
        assert len(rows) == 1
        assert rows[0].token_hash != token

    headers = {"X-Session-Token": token}
    appt = client.post(
        "/api/v1/appointments",
        headers=headers,
        json={
            "centre_id": "sim_chn_santhome_verified",
            "certificate_type": "income",
            "queue_mode": "appointment",
            "slot_hhmm": "10:30",
            "followup_note": "Bring ration card 1234 5678 9012",
        },
    )
    assert appt.status_code == 200
    appt_id = appt.json()["id"]
    assert "1234 5678 9012" not in (appt.json()["followup_note"] or "")

    patched = client.patch(
        f"/api/v1/appointments/{appt_id}",
        headers=headers,
        json={"application_stage": "submitted_at_centre"},
    )
    assert patched.status_code == 200
    assert patched.json()["application_stage"] == "submitted_at_centre"
