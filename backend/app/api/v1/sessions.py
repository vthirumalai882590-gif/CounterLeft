"""Anonymous citizen session endpoints (no names, phones, or document numbers)."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.security import hash_token, mint_token
from app.core.time import iso, now_local
from app.db.models import CitizenSession
from app.db.session import get_session

router = APIRouter(prefix="/sessions", tags=["sessions"])


class CreateSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    locale: Literal["en", "ta", "hi", "tanglish"] = "en"
    family_assisted: bool = False
    consent_acknowledged: bool = True


class UpdateSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    locale: Literal["en", "ta", "hi", "tanglish"] | None = None
    family_assisted: bool | None = None
    consent_acknowledged: bool | None = None


def resolve_session_hash(session: Session, x_session_token: str | None) -> str:
    if not x_session_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "SESSION_REQUIRED", "message": "Anonymous X-Session-Token header required."},
        )
    token_hash = hash_token(x_session_token)
    row = session.get(CitizenSession, token_hash)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "SESSION_NOT_FOUND", "message": "Session token is invalid or expired."},
        )
    row.last_seen_at = now_local()
    session.commit()
    return token_hash


@router.post("", summary="Create an anonymous, PII-free citizen session")
def create_session(
    request: CreateSessionRequest,
    db: Session = Depends(get_session),
) -> dict:
    raw_token = mint_token()
    now = now_local()
    row = CitizenSession(
        token_hash=hash_token(raw_token),
        locale=request.locale,
        family_assisted=request.family_assisted,
        consent_acknowledged=request.consent_acknowledged,
        created_at=now,
        last_seen_at=now,
    )
    db.add(row)
    db.commit()
    return {
        "session_token": raw_token,
        "locale": row.locale,
        "family_assisted": row.family_assisted,
        "consent_acknowledged": row.consent_acknowledged,
        "created_at": iso(now),
        "stores_pii": False,
    }


@router.get("/me", summary="Inspect current anonymous session settings")
def get_my_session(
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    token_hash = resolve_session_hash(db, x_session_token)
    row = db.get(CitizenSession, token_hash)
    assert row is not None
    return {
        "locale": row.locale,
        "family_assisted": row.family_assisted,
        "consent_acknowledged": row.consent_acknowledged,
        "created_at": iso(row.created_at),
        "last_seen_at": iso(row.last_seen_at),
        "stores_pii": False,
    }


@router.patch("/me", summary="Update locale or family-assisted mode on anonymous session")
def update_my_session(
    request: UpdateSessionRequest,
    x_session_token: str | None = Header(default=None),
    db: Session = Depends(get_session),
) -> dict:
    token_hash = resolve_session_hash(db, x_session_token)
    row = db.get(CitizenSession, token_hash)
    assert row is not None
    if request.locale is not None:
        row.locale = request.locale
    if request.family_assisted is not None:
        row.family_assisted = request.family_assisted
    if request.consent_acknowledged is not None:
        row.consent_acknowledged = request.consent_acknowledged
    row.last_seen_at = now_local()
    db.commit()
    return {
        "locale": row.locale,
        "family_assisted": row.family_assisted,
        "consent_acknowledged": row.consent_acknowledged,
        "last_seen_at": iso(row.last_seen_at),
    }
