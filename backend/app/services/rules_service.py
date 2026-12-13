"""Orchestration for rule packs: policy lives here, rule logic lives in app/rules.

Policy decided in this module:

* which pack a request may use (manifest ``current``, never a fixture)
* whether an unverified pack may be served at all (``allow_draft``)
* whether synthetic fixtures may be used (local/test only, env-gated)
* mapping engine results to API payloads

It contains no document requirements and no condition evaluation of its own.
"""

from __future__ import annotations

from typing import Iterable

from app.core.config import get_settings
from app.core.time import iso, now_local
from app.domain.checklist import EvaluationResult
from app.domain.enums import CertificateType, PackStatus
from app.domain.profile import Profile
from app.rules.engine import evaluate_pack, without_rules
from app.rules.loader import RuleRepository, get_repository
from app.rules.schemas import PackSpec

SYNTHETIC_ALLOWED_ENVS = frozenset({"local", "test"})

DRAFT_ONLY_MESSAGE = (
    "Only a draft rule pack exists for this certificate. No human has verified its content, "
    "so nothing is presented as required."
)
NO_PACK_MESSAGE = "No rule pack is published for this certificate."
NO_SYNTHETIC_MESSAGE = "No synthetic fixture exists for this certificate."


class SyntheticRulesForbidden(RuntimeError):
    """Fixtures were requested outside a local/test environment or without the flag."""


class ProfileInvalid(ValueError):
    """The profile references something outside the closed vocabulary."""


class PackNotFound(LookupError):
    """No pack exists for that certificate type and version."""


def repository() -> RuleRepository:
    return get_repository()


def synthetic_enabled() -> bool:
    settings = get_settings()
    return bool(settings.allow_synthetic_rules) and settings.app_env in SYNTHETIC_ALLOWED_ENVS


def _pack_summary(repo: RuleRepository, pack: PackSpec) -> dict:
    current = repo.current_version(pack.certificate_type)
    return {
        "pack_id": pack.pack_id.value,
        "certificate_type": pack.certificate_type.value,
        "version": pack.version,
        "status": pack.status.value,
        "verified": pack.status is PackStatus.VERIFIED,
        "verified_by": pack.verified_by,
        "verified_at": pack.verified_at.isoformat() if pack.verified_at else None,
        "rule_count": len(pack.rules),
        "requirement_count": sum(len(rule.requires) for rule in pack.rules),
        "source_count": len(pack.sources),
        "checksum": repo.checksum_of(pack),
        "current": current == pack.version,
    }


def list_rulesets() -> dict:
    repo = repository()
    return {
        "bundle_digest": repo.bundle_digest,
        "catalog": {
            "document_count": len(repo.catalog),
            "checksum": repo.catalog.checksum,
        },
        "sources": {
            "count": len(repo.sources),
            "checksum": repo.sources.checksum,
        },
        "packs": [_pack_summary(repo, pack) for pack in repo.all_packs()],
        "validation": {
            "ok": repo.report.ok,
            "errors": [issue.as_dict() for issue in repo.report.errors],
            "warnings": [issue.as_dict() for issue in repo.report.warnings],
        },
    }


def pack_detail(certificate_type: CertificateType, version: str) -> dict:
    repo = repository()
    pack = repo.pack(certificate_type, version)
    if pack is None:
        raise PackNotFound(f"{certificate_type.value} {version}")
    summary = _pack_summary(repo, pack)
    summary.update(
        {
            "bundle_digest": repo.bundle_digest,
            "pack": pack.model_dump(mode="json"),
            "citations": [
                repo.citation_sources.citation(source_id).model_dump(mode="json")
                for source_id in sorted({sid for rule in pack.rules for sid in (rule.sources or pack.sources)})
                if source_id in repo.citation_sources
            ],
        }
    )
    return summary


def documents() -> dict:
    repo = repository()
    return {
        "checksum": repo.catalog.checksum,
        "documents": [
            repo.catalog.require(document_id).model_dump(mode="json")
            for document_id in repo.catalog.ids()
        ],
    }


def sources() -> dict:
    repo = repository()
    return {
        "checksum": repo.sources.checksum,
        "sources": [
            repo.sources.get(source_id).model_dump(mode="json")
            for source_id in repo.sources.ids()
            if repo.sources.get(source_id) is not None
        ],
    }


def _evaluate(
    repo: RuleRepository, profile: Profile, pack: PackSpec, evaluated_at
) -> EvaluationResult:
    return evaluate_pack(
        profile=profile,
        pack=pack,
        catalog=repo.catalog,
        sources=repo.citation_sources,
        bundle_digest=repo.bundle_digest,
        evaluated_at=evaluated_at,
    )


def preview(
    profile: Profile,
    certificate_types: Iterable[CertificateType],
    *,
    allow_draft: bool = False,
    allow_synthetic: bool = False,
) -> dict:
    if allow_synthetic and not synthetic_enabled():
        raise SyntheticRulesForbidden(
            "synthetic rule fixtures are only available in a local/test environment "
            "with ALLOW_SYNTHETIC_RULES=1"
        )

    repo = get_repository(include_synthetic=allow_synthetic)

    unknown_documents = [doc for doc in profile.documents_held if doc not in repo.catalog]
    if unknown_documents:
        raise ProfileInvalid(
            f"documents_held references ids outside the catalog: {sorted(unknown_documents)}"
        )

    evaluated_at = now_local()
    results: list[EvaluationResult] = []

    for certificate_type in certificate_types:
        if allow_synthetic:
            fixture = repo.synthetic_pack(certificate_type)
            if fixture is None:
                results.append(
                    without_rules(
                        certificate_type=certificate_type,
                        pack=None,
                        bundle_digest=repo.bundle_digest,
                        evaluated_at=evaluated_at,
                        message=NO_SYNTHETIC_MESSAGE,
                    )
                )
            else:
                results.append(_evaluate(repo, profile, fixture, evaluated_at))
            continue

        pack = repo.current_pack(certificate_type)
        if pack is None:
            results.append(
                without_rules(
                    certificate_type=certificate_type,
                    pack=None,
                    bundle_digest=repo.bundle_digest,
                    evaluated_at=evaluated_at,
                    message=NO_PACK_MESSAGE,
                )
            )
            continue

        if pack.status is PackStatus.VERIFIED or allow_draft:
            results.append(_evaluate(repo, profile, pack, evaluated_at))
            continue

        results.append(
            without_rules(
                certificate_type=certificate_type,
                pack=pack,
                bundle_digest=repo.bundle_digest,
                evaluated_at=evaluated_at,
                message=DRAFT_ONLY_MESSAGE,
            )
        )

    return {
        "bundle_digest": repo.bundle_digest,
        "evaluated_at": iso(evaluated_at),
        "results": [result.model_dump(mode="json") for result in results],
    }
