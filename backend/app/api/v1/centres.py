"""Participating SIMULATED centre discovery, status provenance, and recommendations."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.time import iso, now_local
from app.db.models import Centre, CentreStatusEvent
from app.db.session import get_session
from app.services.centre_service import (
    DEFAULT_LAT,
    DEFAULT_LNG,
    DEFAULT_TALUK,
    portal_summary,
    score_and_recommend,
    serialize_centre,
)

router = APIRouter(tags=["centres"])


class RecommendRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    certificate_types: list[Literal["income", "community", "nativity"]] = Field(
        default_factory=lambda: ["income"],
        min_length=1,
    )
    lat: float = DEFAULT_LAT
    lng: float = DEFAULT_LNG
    citizen_taluk: str = Field(default=DEFAULT_TALUK, min_length=2, max_length=60)
    queue_mode: Literal["appointment", "walkin"] = "appointment"
    exclude_centre_id: str | None = None


@router.get("/portal-status", summary="Shared TN e-Sevai portal status (SIMULATED)")
def get_portal_status(db: Session = Depends(get_session)) -> dict:
    return portal_summary(db)


@router.get("/centres", summary="List SIMULATED e-Sevai centres with provenance & freshness")
def list_centres(
    lat: float = Query(default=DEFAULT_LAT),
    lng: float = Query(default=DEFAULT_LNG),
    citizen_taluk: str = Query(default=DEFAULT_TALUK),
    service: Literal["income", "community", "nativity"] | None = Query(default=None),
    status_filter: Literal["operational", "unconfirmed", "unavailable"] | None = Query(
        default=None, alias="status"
    ),
    db: Session = Depends(get_session),
) -> dict:
    now = now_local()
    rows = db.query(Centre).all()
    items = [
        serialize_centre(row, lat=lat, lng=lng, citizen_taluk=citizen_taluk, now=now)
        for row in rows
    ]
    if service is not None:
        items = [c for c in items if service in c["supported_services"]]
    if status_filter is not None:
        items = [c for c in items if c["operational_status"] == status_filter]
    items.sort(key=lambda c: c["distance_km"])
    return {
        "checked_at": iso(now),
        "portal": portal_summary(db, now=now),
        "is_simulated": True,
        "centres": items,
    }


@router.get("/centres/{centre_id}", summary="Inspect one SIMULATED centre and its status history")
def get_centre(
    centre_id: str,
    lat: float = Query(default=DEFAULT_LAT),
    lng: float = Query(default=DEFAULT_LNG),
    citizen_taluk: str = Query(default=DEFAULT_TALUK),
    db: Session = Depends(get_session),
) -> dict:
    row = db.get(Centre, centre_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "CENTRE_NOT_FOUND", "message": f"Centre '{centre_id}' not found."},
        )
    events = (
        db.query(CentreStatusEvent)
        .filter(CentreStatusEvent.centre_id == centre_id)
        .order_by(CentreStatusEvent.created_at.desc())
        .limit(10)
        .all()
    )
    return {
        "centre": serialize_centre(row, lat=lat, lng=lng, citizen_taluk=citizen_taluk),
        "events": [
            {
                "id": e.id,
                "operational_status": e.operational_status,
                "source_type": e.source_type,
                "operator_available": e.operator_available,
                "equipment_ok": e.equipment_ok,
                "queue_length": e.queue_length,
                "reason": e.reason,
                "is_simulated": True,
                "created_at": iso(e.created_at),
            }
            for e in events
        ],
        "is_simulated": True,
    }


@router.post("/centres/recommend", summary="Rank SIMULATED centres with reasons & blockers")
def recommend(
    request: RecommendRequest,
    db: Session = Depends(get_session),
) -> dict:
    return score_and_recommend(
        db,
        certificate_types=list(request.certificate_types),
        lat=request.lat,
        lng=request.lng,
        citizen_taluk=request.citizen_taluk,
        queue_mode=request.queue_mode,
        exclude_centre_id=request.exclude_centre_id,
    )
