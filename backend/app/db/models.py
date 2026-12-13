"""SQLAlchemy 2 ORM models for CounterSlot AI.

Strict privacy & provenance guarantees:
- No PII columns exist anywhere (no citizen name, phone, email, Aadhaar, PAN, OTP, or address).
- Citizen free-text intake queries are NEVER persisted.
- Every centre, portal state, event, appointment, enquiry, and feedback row carries ``is_simulated``.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class CitizenSession(Base):
    __tablename__ = "citizen_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    locale: Mapped[str] = mapped_column(String(16), default="en")
    family_assisted: Mapped[bool] = mapped_column(Boolean, default=False)
    consent_acknowledged: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Centre(Base):
    __tablename__ = "centres"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name_en: Mapped[str] = mapped_column(String(160))
    name_ta: Mapped[str] = mapped_column(String(160))
    registration_code: Mapped[str] = mapped_column(String(64))
    registration_verified: Mapped[bool] = mapped_column(Boolean, default=True)
    onboarded_by: Mapped[str] = mapped_column(String(120))
    district: Mapped[str] = mapped_column(String(80))
    taluk: Mapped[str] = mapped_column(String(80))
    jurisdiction_taluks: Mapped[list[str]] = mapped_column(JSON, default=list)
    address_en: Mapped[str] = mapped_column(String(240))
    address_ta: Mapped[str] = mapped_column(String(240))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    open_time: Mapped[str] = mapped_column(String(8), default="09:30")
    close_time: Mapped[str] = mapped_column(String(8), default="17:30")
    lunch_start: Mapped[str] = mapped_column(String(8), default="13:30")
    lunch_end: Mapped[str] = mapped_column(String(8), default="14:15")
    supported_services: Mapped[list[str]] = mapped_column(JSON, default=list)
    official_fees_inr: Mapped[dict[str, int]] = mapped_column(JSON, default=dict)
    centre_fees_inr: Mapped[dict[str, int]] = mapped_column(JSON, default=dict)
    govt_processing_days: Mapped[dict[str, str]] = mapped_column(JSON, default=dict)
    operational_status: Mapped[str] = mapped_column(String(24), default="operational")
    status_source: Mapped[str] = mapped_column(String(32), default="operator_reported")
    status_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    operator_available: Mapped[bool] = mapped_column(Boolean, default=True)
    biometric_ready: Mapped[bool] = mapped_column(Boolean, default=True)
    printer_ready: Mapped[bool] = mapped_column(Boolean, default=True)
    connectivity_ok: Mapped[bool] = mapped_column(Boolean, default=True)
    active_queue_walkin: Mapped[int] = mapped_column(Integer, default=0)
    active_queue_appointment: Mapped[int] = mapped_column(Integer, default=0)
    walkin_capacity_ratio: Mapped[float] = mapped_column(Float, default=0.4)
    avg_service_minutes: Mapped[int] = mapped_column(Integer, default=9)
    last_disruption_reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)


class SystemPortalStatus(Base):
    __tablename__ = "system_portal_status"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    portal_name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(24), default="operational")
    affected_services: Mapped[list[str]] = mapped_column(JSON, default=list)
    source_type: Mapped[str] = mapped_column(String(32), default="operator_reported")
    note_en: Mapped[str] = mapped_column(String(280), default="")
    note_ta: Mapped[str] = mapped_column(String(280), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)


class CentreStatusEvent(Base):
    __tablename__ = "centre_status_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    centre_id: Mapped[str] = mapped_column(ForeignKey("centres.id", ondelete="CASCADE"), index=True)
    operational_status: Mapped[str] = mapped_column(String(24))
    source_type: Mapped[str] = mapped_column(String(32))
    operator_available: Mapped[bool] = mapped_column(Boolean, default=True)
    equipment_ok: Mapped[bool] = mapped_column(Boolean, default=True)
    queue_length: Mapped[int] = mapped_column(Integer, default=0)
    reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Appointment(Base):
    __tablename__ = "appointments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    session_hash: Mapped[str] = mapped_column(String(64), index=True)
    centre_id: Mapped[str] = mapped_column(ForeignKey("centres.id", ondelete="CASCADE"), index=True)
    certificate_type: Mapped[str] = mapped_column(String(32))
    queue_mode: Mapped[str] = mapped_column(String(24), default="appointment")
    slot_time: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    travel_minutes: Mapped[int] = mapped_column(Integer, default=20)
    prep_buffer_minutes: Mapped[int] = mapped_column(Integer, default=15)
    status: Mapped[str] = mapped_column(String(32), default="booked")
    application_stage: Mapped[str] = mapped_column(String(32), default="planned")
    followup_note: Mapped[str | None] = mapped_column(String(160), nullable=True)
    reminder_date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    last_recheck_verdict: Mapped[str | None] = mapped_column(String(32), nullable=True)
    last_recheck_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AdvanceEnquiry(Base):
    __tablename__ = "advance_enquiries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_hash: Mapped[str] = mapped_column(String(64), index=True)
    centre_id: Mapped[str] = mapped_column(ForeignKey("centres.id", ondelete="CASCADE"), index=True)
    certificate_type: Mapped[str] = mapped_column(String(32))
    checklist_ready_count: Mapped[int] = mapped_column(Integer, default=0)
    checklist_total_count: Mapped[int] = mapped_column(Integer, default=0)
    deadline_window: Mapped[str] = mapped_column(String(32), default="this_week")
    message_text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="pending")
    operator_reply: Mapped[str | None] = mapped_column(Text, nullable=True)
    replied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class FeedbackReport(Base):
    __tablename__ = "feedback_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    centre_id: Mapped[str] = mapped_column(ForeignKey("centres.id", ondelete="CASCADE"), index=True)
    report_type: Mapped[str] = mapped_column(String(32))
    certificate_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    quoted_fee_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    official_fee_inr: Mapped[int | None] = mapped_column(Integer, nullable=True)
    notes: Mapped[str | None] = mapped_column(String(280), nullable=True)
    source_type: Mapped[str] = mapped_column(String(32), default="citizen_reported")
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
