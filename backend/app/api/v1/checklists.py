"""Stateless checklist preview.

No session, no persistence, no identity data: this endpoint evaluates the profile against a
pack and returns the result. A certificate with no verified rules comes back with an
explicit status and message rather than an empty list, because an empty list would read as
"bring nothing" -- the most dangerous mistake this product could make.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, ConfigDict

from app.domain.enums import CertificateType
from app.domain.feasibility import FeasibilityInput, evaluate_feasibility
from app.domain.profile import Profile
from app.rules.loader import get_repository
from app.rules.engine import evaluate_pack
from app.core.time import now_local
from app.services import rules_service

router = APIRouter(tags=["checklists"])


class PreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile: Profile = Profile()
    certificate_types: tuple[CertificateType, ...] = (
        CertificateType.INCOME,
        CertificateType.COMMUNITY,
        CertificateType.NATIVITY,
    )
    allow_draft: bool = False
    allow_synthetic: bool = False


class FeasibilityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile: Profile = Profile()
    certificate_types: tuple[CertificateType, ...] = (CertificateType.INCOME,)
    feasibility: FeasibilityInput = FeasibilityInput()
    allow_draft: bool = True
    allow_synthetic: bool = False


@router.post("/checklists/preview", summary="Evaluate a profile against published rules")
def preview(request: PreviewRequest) -> dict:
    try:
        return rules_service.preview(
            request.profile,
            request.certificate_types,
            allow_draft=request.allow_draft,
            allow_synthetic=request.allow_synthetic,
        )
    except rules_service.SyntheticRulesForbidden as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "SYNTHETIC_RULES_FORBIDDEN", "message": str(exc)},
        ) from None
    except rules_service.ProfileInvalid as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "PROFILE_INVALID", "message": str(exc)},
        ) from None


@router.post("/checklists/feasibility", summary="Evaluate online vs centre application feasibility")
def feasibility(request: FeasibilityRequest) -> dict:
    try:
        if request.allow_synthetic and not rules_service.synthetic_enabled():
            raise rules_service.SyntheticRulesForbidden(
                "synthetic rule fixtures are only available in a local/test environment "
                "with ALLOW_SYNTHETIC_RULES=1"
            )
        repo = get_repository(include_synthetic=request.allow_synthetic)
        unknown_docs = [doc for doc in request.profile.documents_held if doc not in repo.catalog]
        if unknown_docs:
            raise rules_service.ProfileInvalid(
                f"documents_held references ids outside the catalog: {sorted(unknown_docs)}"
            )
        evaluated_at = now_local()
        evals = []
        for cert in request.certificate_types:
            pack = repo.synthetic_pack(cert) if request.allow_synthetic else repo.current_pack(cert)
            if pack is not None and (pack.verified_by is not None or request.allow_draft or request.allow_synthetic):
                evals.append(
                    evaluate_pack(
                        profile=request.profile,
                        pack=pack,
                        catalog=repo.catalog,
                        sources=repo.citation_sources,
                        bundle_digest=repo.bundle_digest,
                        evaluated_at=evaluated_at,
                    )
                )
        assessment = evaluate_feasibility(
            inputs=request.feasibility,
            documents_held=request.profile.documents_held,
            evaluations=tuple(evals),
            certificate_types=request.certificate_types,
        )
        return assessment.model_dump(mode="json")
    except rules_service.SyntheticRulesForbidden as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "SYNTHETIC_RULES_FORBIDDEN", "message": str(exc)},
        ) from None
    except rules_service.ProfileInvalid as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "PROFILE_INVALID", "message": str(exc)},
        ) from None
