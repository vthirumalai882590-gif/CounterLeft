"""Read-only transparency endpoints for rule packs, the catalog and the source registry.

These exist so a citizen, a reviewer or a judge can see exactly which rule content produced
a checklist, what it cites, and what the catalog contains -- without any hidden step.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.domain.enums import CertificateType
from app.services import rules_service

router = APIRouter(tags=["rules"])


@router.get("/rulesets", summary="Published rule packs, with checksums")
def list_rulesets() -> dict:
    return rules_service.list_rulesets()


@router.get("/rulesets/{certificate_type}/{version}", summary="One rule pack in full")
def get_ruleset(certificate_type: CertificateType, version: str) -> dict:
    try:
        return rules_service.pack_detail(certificate_type, version)
    except rules_service.PackNotFound:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "RULESET_NOT_FOUND",
                "message": f"No pack '{certificate_type.value}' version '{version}'.",
            },
        ) from None


@router.get("/documents", summary="Canonical document catalog (vocabulary, not requirements)")
def list_documents() -> dict:
    return rules_service.documents()


@router.get("/sources", summary="Citation registry")
def list_sources() -> dict:
    return rules_service.sources()
