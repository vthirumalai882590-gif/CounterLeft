"""Deterministic SIMULATED seed data for participating Tamil Nadu e-Sevai centres.

Every record seeded here has ``is_simulated = True``. These centres exist purely for the
hackathon prototype and controlled disruption scenarios, never representing live TNeGA feeds.
"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from app.core.time import now_local
from app.db.models import Centre, CentreStatusEvent, SystemPortalStatus
from app.domain.constants import (
    SOURCE_CITIZEN_REPORTED,
    SOURCE_INDEPENDENTLY_VERIFIED,
    SOURCE_OPERATOR_REPORTED,
)

OFFICIAL_FEES = {"income": 60, "community": 60, "nativity": 60}
GOVT_DAYS = {
    "income": "7-15 working days",
    "community": "15 working days",
    "nativity": "15 working days",
}


def build_seed_centres(now) -> list[Centre]:
    return [
        Centre(
            id="sim_chn_mylapore_south",
            name_en="Mylapore South e-Sevai Kendra (SIMULATED)",
            name_ta="மயிலாப்பூர் தெற்கு இ-சேவை மையம் (உருவகப்படுத்தப்பட்டது)",
            registration_code="SIM-TNEGA-CHN-101",
            registration_verified=True,
            onboarded_by="Simulated Chennai District Coordinator",
            district="Chennai",
            taluk="Mylapore",
            jurisdiction_taluks=["Mylapore", "Triplicane", "Guindy"],
            address_en="18 Luz Church Road, Mylapore, Chennai 600004 (Simulated)",
            address_ta="18 லஸ் சர்ச் சாலை, மயிலாப்பூர், சென்னை 600004",
            lat=13.0338,
            lng=80.2689,
            open_time="09:00",
            close_time="20:30",
            lunch_start="13:30",
            lunch_end="14:00",
            supported_services=["income", "community", "nativity"],
            official_fees_inr=dict(OFFICIAL_FEES),
            centre_fees_inr=dict(OFFICIAL_FEES),
            govt_processing_days=dict(GOVT_DAYS),
            operational_status="unavailable",
            status_source=SOURCE_OPERATOR_REPORTED,
            status_updated_at=now - timedelta(minutes=40),
            operator_available=False,
            biometric_ready=True,
            printer_ready=True,
            connectivity_ok=True,
            active_queue_walkin=0,
            active_queue_appointment=2,
            walkin_capacity_ratio=0.4,
            avg_service_minutes=9,
            last_disruption_reason="Operator away for VAO field reconciliation (reported closed 40 min ago)",
            is_simulated=True,
        ),
        Centre(
            id="sim_chn_santhome_verified",
            name_en="Santhome Civic e-Sevai Hub (SIMULATED)",
            name_ta="சாந்தோம் நகர இ-சேவை மையம் (உருவகப்படுத்தப்பட்டது)",
            registration_code="SIM-TNEGA-CHN-102",
            registration_verified=True,
            onboarded_by="Simulated Chennai District Coordinator",
            district="Chennai",
            taluk="Mylapore",
            jurisdiction_taluks=["Mylapore", "Triplicane"],
            address_en="42 Santhome High Road, Mylapore, Chennai 600004 (Simulated)",
            address_ta="42 சாந்தோம் நெடுஞ்சாலை, மயிலாப்பூர், சென்னை 600004",
            lat=13.0319,
            lng=80.2775,
            open_time="08:30",
            close_time="21:00",
            lunch_start="13:30",
            lunch_end="14:00",
            supported_services=["income", "community", "nativity"],
            official_fees_inr=dict(OFFICIAL_FEES),
            centre_fees_inr=dict(OFFICIAL_FEES),
            govt_processing_days=dict(GOVT_DAYS),
            operational_status="operational",
            status_source=SOURCE_INDEPENDENTLY_VERIFIED,
            status_updated_at=now - timedelta(minutes=8),
            operator_available=True,
            biometric_ready=True,
            printer_ready=True,
            connectivity_ok=True,
            active_queue_walkin=2,
            active_queue_appointment=1,
            walkin_capacity_ratio=0.45,
            avg_service_minutes=8,
            last_disruption_reason=None,
            is_simulated=True,
        ),
        Centre(
            id="sim_chn_adyar_main",
            name_en="Adyar Gandhi Nagar e-Sevai Centre (SIMULATED)",
            name_ta="அடையாறு காந்தி நகர் இ-சேவை மையம் (உருவகப்படுத்தப்பட்டது)",
            registration_code="SIM-TNEGA-CHN-103",
            registration_verified=True,
            onboarded_by="Simulated Chennai District Coordinator",
            district="Chennai",
            taluk="Mylapore",
            jurisdiction_taluks=["Mylapore", "Guindy", "Velachery"],
            address_en="7 2nd Main Road, Gandhi Nagar, Adyar, Chennai 600020 (Simulated)",
            address_ta="7, 2-வது பிரதான சாலை, காந்தி நகர், அடையாறு, சென்னை 600020",
            lat=13.0067,
            lng=80.2546,
            open_time="09:00",
            close_time="20:00",
            lunch_start="13:30",
            lunch_end="14:15",
            supported_services=["income", "community", "nativity"],
            official_fees_inr=dict(OFFICIAL_FEES),
            centre_fees_inr=dict(OFFICIAL_FEES),
            govt_processing_days=dict(GOVT_DAYS),
            operational_status="operational",
            status_source=SOURCE_OPERATOR_REPORTED,
            status_updated_at=now - timedelta(minutes=14),
            operator_available=True,
            biometric_ready=True,
            printer_ready=True,
            connectivity_ok=True,
            active_queue_walkin=9,
            active_queue_appointment=3,
            walkin_capacity_ratio=0.35,
            avg_service_minutes=9,
            last_disruption_reason="Moderate afternoon walk-in queue",
            is_simulated=True,
        ),
        Centre(
            id="sim_chn_tnagar_stale",
            name_en="T. Nagar Usman Road CSC e-Sevai (SIMULATED)",
            name_ta="தி. நகர் உஸ்மான் சாலை இ-சேவை (உருவகப்படுத்தப்பட்டது)",
            registration_code="SIM-TNEGA-CHN-104",
            registration_verified=True,
            onboarded_by="Simulated Chennai District Coordinator",
            district="Chennai",
            taluk="Mambalam",
            jurisdiction_taluks=["Mambalam", "Guindy", "Mylapore"],
            address_en="112 North Usman Road, T. Nagar, Chennai 600017 (Simulated)",
            address_ta="112 வடக்கு உஸ்மான் சாலை, தி. நகர், சென்னை 600017",
            lat=13.0442,
            lng=80.2337,
            open_time="09:30",
            close_time="19:30",
            lunch_start="13:30",
            lunch_end="14:15",
            supported_services=["income", "community", "nativity"],
            official_fees_inr=dict(OFFICIAL_FEES),
            centre_fees_inr={"income": 90, "community": 85, "nativity": 85},
            govt_processing_days=dict(GOVT_DAYS),
            operational_status="operational",
            status_source=SOURCE_CITIZEN_REPORTED,
            status_updated_at=now - timedelta(minutes=95),
            operator_available=True,
            biometric_ready=True,
            printer_ready=True,
            connectivity_ok=True,
            active_queue_walkin=4,
            active_queue_appointment=1,
            walkin_capacity_ratio=0.5,
            avg_service_minutes=10,
            last_disruption_reason="No operator check-in for > 60 min (marked unconfirmed); quoted fee above Rs 60",
            is_simulated=True,
        ),
        Centre(
            id="sim_chn_guindy_printer",
            name_en="Guindy Taluk Annex e-Sevai (SIMULATED)",
            name_ta="கிண்டி வட்ட இ-சேவை மையம் (உருவகப்படுத்தப்பட்டது)",
            registration_code="SIM-TNEGA-CHN-105",
            registration_verified=True,
            onboarded_by="Simulated Chennai District Coordinator",
            district="Chennai",
            taluk="Guindy",
            jurisdiction_taluks=["Guindy", "Mambalam"],
            address_en="25 GST Road, Guindy, Chennai 600032 (Simulated)",
            address_ta="25 ஜி.எஸ்.டி சாலை, கிண்டி, சென்னை 600032",
            lat=13.0086,
            lng=80.2124,
            open_time="09:30",
            close_time="18:30",
            lunch_start="13:30",
            lunch_end="14:15",
            supported_services=["income", "community"],
            official_fees_inr=dict(OFFICIAL_FEES),
            centre_fees_inr=dict(OFFICIAL_FEES),
            govt_processing_days=dict(GOVT_DAYS),
            operational_status="operational",
            status_source=SOURCE_OPERATOR_REPORTED,
            status_updated_at=now - timedelta(minutes=18),
            operator_available=True,
            biometric_ready=True,
            printer_ready=False,
            connectivity_ok=True,
            active_queue_walkin=3,
            active_queue_appointment=1,
            walkin_capacity_ratio=0.4,
            avg_service_minutes=10,
            last_disruption_reason="Thermal receipt printer offline; acknowledgement slip via SMS only",
            is_simulated=True,
        ),
        Centre(
            id="sim_cgl_tambaram_outjuris",
            name_en="Tambaram East Municipal e-Sevai (SIMULATED)",
            name_ta="தாம்பரம் கிழக்கு நகராட்சி இ-சேவை (உருவகப்படுத்தப்பட்டது)",
            registration_code="SIM-TNEGA-CGL-201",
            registration_verified=True,
            onboarded_by="Simulated Chengalpattu District Coordinator",
            district="Chengalpattu",
            taluk="Tambaram",
            jurisdiction_taluks=["Tambaram", "Pallavaram"],
            address_en="54 Velachery Main Road, East Tambaram 600059 (Simulated)",
            address_ta="54 வேளச்சேரி பிரதான சாலை, கிழக்கு தாம்பரம் 600059",
            lat=12.9279,
            lng=80.1301,
            open_time="09:00",
            close_time="19:30",
            lunch_start="13:30",
            lunch_end="14:15",
            supported_services=["income", "community", "nativity"],
            official_fees_inr=dict(OFFICIAL_FEES),
            centre_fees_inr=dict(OFFICIAL_FEES),
            govt_processing_days=dict(GOVT_DAYS),
            operational_status="operational",
            status_source=SOURCE_INDEPENDENTLY_VERIFIED,
            status_updated_at=now - timedelta(minutes=6),
            operator_available=True,
            biometric_ready=True,
            printer_ready=True,
            connectivity_ok=True,
            active_queue_walkin=1,
            active_queue_appointment=1,
            walkin_capacity_ratio=0.5,
            avg_service_minutes=8,
            last_disruption_reason=None,
            is_simulated=True,
        ),
    ]


def seed_if_empty(session: Session) -> None:
    now = now_local()
    portal = session.get(SystemPortalStatus, "tn_esevai_portal")
    if portal is None:
        session.add(
            SystemPortalStatus(
                id="tn_esevai_portal",
                portal_name="TN e-Sevai / Revenue Portal (SIMULATED)",
                status="operational",
                affected_services=[],
                source_type=SOURCE_OPERATOR_REPORTED,
                note_en="Simulated portal monitor: revenue certificate filing responding normally.",
                note_ta="உருவகப்படுத்தப்பட்ட போர்டல் கண்காணிப்பு: சான்றிதழ் சேவைகள் இயங்குகின்றன.",
                updated_at=now - timedelta(minutes=5),
                is_simulated=True,
            )
        )

    existing_count = session.query(Centre).count()
    if existing_count == 0:
        centres = build_seed_centres(now)
        session.add_all(centres)
        for c in centres:
            session.add(
                CentreStatusEvent(
                    centre_id=c.id,
                    operational_status=c.operational_status,
                    source_type=c.status_source,
                    operator_available=c.operator_available,
                    equipment_ok=(c.biometric_ready and c.printer_ready and c.connectivity_ok),
                    queue_length=c.active_queue_walkin + c.active_queue_appointment,
                    reason=c.last_disruption_reason,
                    is_simulated=True,
                    created_at=c.status_updated_at,
                )
            )
    session.commit()


def reset_simulated_data(session: Session) -> None:
    now = now_local()
    portal = session.get(SystemPortalStatus, "tn_esevai_portal")
    if portal is not None:
        portal.status = "operational"
        portal.affected_services = []
        portal.source_type = SOURCE_OPERATOR_REPORTED
        portal.note_en = "Simulated portal monitor: revenue certificate filing responding normally."
        portal.note_ta = "உருவகப்படுத்தப்பட்ட போர்டல் கண்காணிப்பு: சான்றிதழ் சேவைகள் இயங்குகின்றன."
        portal.updated_at = now - timedelta(minutes=5)

    defaults = {c.id: c for c in build_seed_centres(now)}
    for cid, template in defaults.items():
        row = session.get(Centre, cid)
        if row is None:
            session.add(template)
        else:
            row.operational_status = template.operational_status
            row.status_source = template.status_source
            row.status_updated_at = template.status_updated_at
            row.operator_available = template.operator_available
            row.biometric_ready = template.biometric_ready
            row.printer_ready = template.printer_ready
            row.connectivity_ok = template.connectivity_ok
            row.active_queue_walkin = template.active_queue_walkin
            row.active_queue_appointment = template.active_queue_appointment
            row.walkin_capacity_ratio = template.walkin_capacity_ratio
            row.centre_fees_inr = dict(template.centre_fees_inr)
            row.last_disruption_reason = template.last_disruption_reason
    session.commit()
