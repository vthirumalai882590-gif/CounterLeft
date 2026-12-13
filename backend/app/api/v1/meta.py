"""Meta endpoints: liveness plus an explicit statement of what this service is and is not."""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import text

from app.core.config import get_settings
from app.core.time import iso, now_local
from app.db.models import Centre
from app.db.session import get_engine
from app.domain import constants
from app.domain.enums import RuleEngineStatus
from app.rules.errors import RulePackError
from app.services import rules_service

router = APIRouter(prefix="/meta", tags=["meta"])


class Checks(BaseModel):
    llm_configured: bool
    llm_model: str | None
    operator_auth_configured: bool
    database: str
    rules_engine: str
    rulesets_loaded: int
    rules_verified: int
    rules_errors: int
    bundle_digest: str | None


class Disclosures(BaseModel):
    simulated_data: bool
    government_integration: bool
    ai_generates_requirements: bool
    stores_identity_documents: bool


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    checked_at: str
    timezone: str
    checks: Checks
    disclosures: Disclosures


def _database_state() -> str:
    try:
        engine = get_engine()
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            conn.execute(text(f"SELECT COUNT(*) FROM {Centre.__tablename__}"))
        return "ready"
    except Exception:
        return "not_initialised"


def _engine_state() -> tuple[str, int, int, str | None, int]:
    """Report the rule engine honestly: ready, or degraded with an error count."""
    try:
        repo = rules_service.repository()
    except RulePackError as exc:
        return RuleEngineStatus.DEGRADED.value, 0, 0, None, len(exc.report.errors)
    return (
        RuleEngineStatus.READY.value,
        len(repo.all_packs()),
        repo.verified_count(),
        repo.bundle_digest,
        len(repo.report.errors),
    )


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Liveness and configuration disclosure",
)
def health() -> HealthResponse:
    settings = get_settings()
    engine_status, rulesets_loaded, rules_verified, bundle_digest, rules_errors = _engine_state()
    return HealthResponse(
        status="ok",
        service="counterslot-api",
        version=settings.version,
        environment=settings.app_env,
        checked_at=iso(now_local()),
        timezone=settings.timezone,
        checks=Checks(
            llm_configured=settings.llm_configured,
            llm_model=settings.adaption_model if settings.llm_configured else None,
            operator_auth_configured=settings.operator_token is not None,
            database=_database_state(),
            rules_engine=engine_status,
            rulesets_loaded=rulesets_loaded,
            rules_verified=rules_verified,
            rules_errors=rules_errors,
            bundle_digest=bundle_digest,
        ),

        disclosures=Disclosures(
            simulated_data=constants.ALL_CENTRE_DATA_SIMULATED,
            government_integration=constants.GOVERNMENT_INTEGRATION,
            ai_generates_requirements=constants.AI_GENERATES_REQUIREMENTS,
            stores_identity_documents=constants.STORES_IDENTITY_DOCUMENTS,
        ),
    )
