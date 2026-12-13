"""Every gate a rule pack must pass before the engine is allowed to use it.

Each refusal has a stable code. The gates exist so the project's claims are mechanical:

* a requirement can only name a catalogued document        -> UNKNOWN_DOCUMENT
* a rule can only cite a registered source                 -> UNKNOWN_SOURCE / MISSING_SOURCE
* a rule can only reference a profile field that exists     -> UNKNOWN_FIELD
* a verified pack must have a named human in the ledger     -> VERIFIED_WITHOUT_REVIEW_RECORD
* a synthetic fixture can never be promoted silently        -> SYNTHETIC_VERSION_MISMATCH etc.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Sequence

from app.domain.conditions import atoms
from app.domain.enums import Op, PackStatus, RequirementLevel
from app.domain.profile import PROFILE_FIELDS, FieldSpec
from app.domain.requirements import RequirementSpec, RuleSpec
from app.rules.catalog import DocumentCatalog
from app.rules.checksum import pack_checksum
from app.rules.errors import ERROR, WARNING, ValidationIssue, ValidationReport
from app.rules.reviews import PLACEHOLDER_REVIEWERS, ReviewLedger, is_placeholder_reviewer
from app.rules.schemas import (
    RELEASE_VERSION_PATTERN,
    SYNTHETIC_VERSION_PATTERN,
    ManifestSpec,
    PackSpec,
)
from app.rules.sources import SourceRegistry

import re

_ENUM_OPS = frozenset({Op.EQ, Op.IN_, Op.EXISTS})
_ENUM_LIST_OPS = frozenset({Op.CONTAINS, Op.EXISTS})


@dataclass(frozen=True)
class PackContext:
    """Everything a pack is validated against."""

    catalog: DocumentCatalog
    sources: SourceRegistry
    reviews: ReviewLedger
    in_synthetic_dir: bool = False
    location: str = ""


def _err(code: str, message: str, location: str) -> ValidationIssue:
    return ValidationIssue(ERROR, code, message, location)


def _warn(code: str, message: str, location: str) -> ValidationIssue:
    return ValidationIssue(WARNING, code, message, location)


def _allowed_ops(spec: FieldSpec) -> frozenset[Op]:
    return _ENUM_LIST_OPS if spec.kind == "enum_list" else _ENUM_OPS


def _validate_condition(
    condition, *, where: str, context: PackContext, issues: list[ValidationIssue]
) -> None:
    for node in atoms(condition):
        assert node.field is not None and node.op is not None
        spec = PROFILE_FIELDS.get(node.field)
        if spec is None:
            issues.append(
                _err(
                    "UNKNOWN_FIELD",
                    f"'{node.field}' is not a profile field; the vocabulary is closed",
                    where,
                )
            )
            continue
        if node.op not in _allowed_ops(spec):
            issues.append(
                _err(
                    "INVALID_OPERATOR",
                    f"op '{node.op.value}' cannot be used on {spec.kind} field '{node.field}'",
                    where,
                )
            )
            continue

        if spec.kind == "enum":
            if node.op is Op.EQ and str(node.value) not in spec.values:
                issues.append(
                    _err(
                        "INVALID_ENUM_VALUE",
                        f"'{node.value}' is not a value of '{node.field}'",
                        where,
                    )
                )
            elif node.op is Op.IN_:
                for value in node.values or ():
                    if str(value) not in spec.values:
                        issues.append(
                            _err(
                                "INVALID_ENUM_VALUE",
                                f"'{value}' is not a value of '{node.field}'",
                                where,
                            )
                        )
        elif spec.kind == "enum_list" and node.op is Op.CONTAINS:
            if str(node.value) not in context.catalog:
                issues.append(
                    _err(
                        "INVALID_DOCUMENT_REFERENCE",
                        f"'{node.value}' is not a catalogued document id",
                        where,
                    )
                )


def _validate_requirement(
    requirement: RequirementSpec,
    *,
    where: str,
    context: PackContext,
    issues: list[ValidationIssue],
) -> None:
    if requirement.document not in context.catalog:
        issues.append(
            _err(
                "UNKNOWN_DOCUMENT",
                f"document '{requirement.document}' is not in the canonical catalog",
                where,
            )
        )

    level = requirement.level
    if level is RequirementLevel.CONDITIONAL and requirement.when is None:
        issues.append(
            _err(
                "CONDITIONAL_WITHOUT_WHEN",
                f"conditional requirement '{requirement.document}' needs its own 'when'",
                where,
            )
        )
    if level is RequirementLevel.MANDATORY and requirement.when is not None:
        issues.append(
            _err(
                "MANDATORY_WITH_WHEN",
                f"mandatory requirement '{requirement.document}' must not carry a 'when'; "
                "express the condition on the rule instead",
                where,
            )
        )
    if level is RequirementLevel.ALTERNATIVE and requirement.group is None:
        issues.append(
            _err(
                "ALTERNATIVE_WITHOUT_GROUP",
                f"alternative requirement '{requirement.document}' needs a 'group'",
                where,
            )
        )
    if level is not RequirementLevel.ALTERNATIVE and requirement.group is not None:
        issues.append(
            _err(
                "GROUP_ON_NON_ALTERNATIVE",
                f"only alternative requirements may declare a group "
                f"('{requirement.document}' is {level.value})",
                where,
            )
        )

    if requirement.when is not None:
        _validate_condition(
            requirement.when,
            where=f"{where}/{requirement.document}.when",
            context=context,
            issues=issues,
        )


def _validate_rule(
    rule: RuleSpec, *, where: str, context: PackContext, pack: PackSpec,
    issues: list[ValidationIssue],
) -> None:
    _validate_condition(rule.when, where=f"{where}/when", context=context, issues=issues)

    effective_sources = rule.sources or pack.sources
    if not effective_sources:
        issues.append(
            _err(
                "MISSING_SOURCE",
                f"rule '{rule.code}' cites no source; every requirement must be traceable",
                where,
            )
        )

    for source_id in effective_sources:
        entry = context.sources.get(source_id)
        if entry is None:
            issues.append(
                _err(
                    "UNKNOWN_SOURCE",
                    f"rule '{rule.code}' cites unknown source '{source_id}'",
                    where,
                )
            )
            continue
        if pack.status is PackStatus.VERIFIED and entry.is_synthetic:
            issues.append(
                _err(
                    "VERIFIED_CITES_SYNTHETIC_SOURCE",
                    f"verified pack '{pack.pack_id.value}' cites synthetic source '{source_id}'",
                    where,
                )
            )
        elif pack.status is not PackStatus.SYNTHETIC and entry.is_synthetic:
            issues.append(
                _err(
                    "SYNTHETIC_SOURCE_IN_RELEASE_PACK",
                    f"pack '{pack.pack_id.value}' ({pack.status.value}) cites synthetic "
                    f"source '{source_id}'; use a real citation or keep the pack synthetic",
                    where,
                )
            )
        elif pack.status is PackStatus.SYNTHETIC and not entry.is_synthetic:
            issues.append(
                _err(
                    "SYNTHETIC_PACK_NEEDS_SYNTHETIC_SOURCE",
                    f"synthetic pack '{pack.pack_id.value}' cites real source '{source_id}'; "
                    "a fixture must not borrow a real citation",
                    where,
                )
            )

    if not rule.requires:
        issues.append(
            _warn("RULE_WITHOUT_REQUIREMENTS", f"rule '{rule.code}' asks for nothing", where)
        )

    seen: set[tuple[str, str, str | None]] = set()
    for index, requirement in enumerate(rule.requires):
        req_where = f"{where}/requires[{index}]"
        _validate_requirement(
            requirement, where=req_where, context=context, issues=issues
        )
        key = (requirement.document, requirement.level.value, requirement.group)
        if key in seen:
            issues.append(
                _err(
                    "DUPLICATE_REQUIREMENT",
                    f"rule '{rule.code}' lists '{requirement.document}' twice at the same level",
                    req_where,
                )
            )
        seen.add(key)


def _validate_groups(
    pack: PackSpec, *, where: str, issues: list[ValidationIssue]
) -> None:
    members: dict[str, list[RequirementSpec]] = {}
    for rule in pack.rules:
        for requirement in rule.requires:
            if requirement.level is RequirementLevel.ALTERNATIVE and requirement.group:
                members.setdefault(requirement.group, []).append(requirement)

    for group_id, group_members in sorted(members.items()):
        documents = sorted({m.document for m in group_members})
        if len(documents) < 2:
            issues.append(
                _err(
                    "GROUP_SINGLE_MEMBER",
                    f"alternative group '{group_id}' needs at least two documents",
                    where,
                )
            )
        levels = {m.level for m in group_members}
        if len(levels) > 1:
            issues.append(
                _err(
                    "GROUP_MIXED_LEVELS",
                    f"alternative group '{group_id}' mixes requirement levels",
                    where,
                )
            )


def validate_pack(pack: PackSpec, context: PackContext) -> tuple[ValidationIssue, ...]:
    where = context.location or f"{pack.pack_id.value}/{pack.version}"
    issues: list[ValidationIssue] = []

    if pack.pack_id != pack.certificate_type:
        issues.append(
            _err(
                "PACK_ID_MISMATCH",
                f"pack_id '{pack.pack_id.value}' does not match certificate_type "
                f"'{pack.certificate_type.value}'",
                where,
            )
        )

    if pack.status is PackStatus.SYNTHETIC:
        if not re.match(SYNTHETIC_VERSION_PATTERN, pack.version):
            issues.append(
                _err(
                    "SYNTHETIC_VERSION_MISMATCH",
                    f"synthetic pack version '{pack.version}' must match "
                    f"{SYNTHETIC_VERSION_PATTERN} so it can never pass as a release",
                    where,
                )
            )
        if not context.in_synthetic_dir:
            issues.append(
                _err(
                    "SYNTHETIC_OUTSIDE_SYNTHETIC_DIR",
                    "a synthetic pack must live under rulesets/_synthetic/",
                    where,
                )
            )
    else:
        if not re.match(RELEASE_VERSION_PATTERN, pack.version):
            issues.append(
                _err(
                    "INVALID_VERSION",
                    f"version '{pack.version}' must match {RELEASE_VERSION_PATTERN}",
                    where,
                )
            )
        if context.in_synthetic_dir:
            issues.append(
                _err(
                    "RELEASE_PACK_IN_SYNTHETIC_DIR",
                    f"{pack.status.value} pack '{pack.pack_id.value}' is inside "
                    "rulesets/_synthetic/ and would be ignored by production loading",
                    where,
                )
            )

    if pack.status is PackStatus.VERIFIED:
        if not pack.verified_by or pack.verified_at is None:
            issues.append(
                _err(
                    "VERIFIED_WITHOUT_REVIEWER",
                    "a verified pack needs verified_by and verified_at",
                    where,
                )
            )
        if not pack.rules:
            issues.append(
                _err("VERIFIED_PACK_EMPTY", "a verified pack must contain at least one rule", where)
            )
    else:
        if pack.verified_by is not None or pack.verified_at is not None:
            issues.append(
                _err(
                    "UNVERIFIED_HAS_REVIEWER",
                    f"only a verified pack may carry verified_by/verified_at "
                    f"(status is {pack.status.value})",
                    where,
                )
            )

    if pack.status is PackStatus.VERIFIED:
        record = context.reviews.find(pack.pack_id, pack.version)
        if record is None:
            issues.append(
                _err(
                    "VERIFIED_WITHOUT_REVIEW_RECORD",
                    f"no review record for {pack.pack_id.value} {pack.version}; "
                    "a human must sign the ledger before a pack can be verified",
                    where,
                )
            )
        else:
            if record.decision != "approved":
                issues.append(
                    _err(
                        "REVIEW_REJECTED",
                        f"review for {pack.pack_id.value} {pack.version} is "
                        f"'{record.decision}', not approved",
                        where,
                    )
                )
            if is_placeholder_reviewer(record.reviewer):
                issues.append(
                    _err(
                        "REVIEWER_PLACEHOLDER",
                        f"reviewer '{record.reviewer}' looks like a placeholder; "
                        f"placeholders are {sorted(PLACEHOLDER_REVIEWERS)[:6]}...",
                        where,
                    )
                )
            if pack.verified_by and record.reviewer.strip().lower() != pack.verified_by.strip().lower():
                issues.append(
                    _err(
                        "REVIEWER_MISMATCH",
                        f"pack says verified_by '{pack.verified_by}' but the ledger says "
                        f"'{record.reviewer}'",
                        where,
                    )
                )
            if pack.verified_at is not None and record.reviewed_on != pack.verified_at:
                issues.append(
                    _warn(
                        "REVIEW_DATE_MISMATCH",
                        f"verified_at {pack.verified_at} differs from reviewed_on "
                        f"{record.reviewed_on}",
                        where,
                    )
                )

    if pack.expected_checksum is not None:
        actual = pack_checksum(pack.model_dump(mode="json", exclude_none=True))
        if actual != pack.expected_checksum:
            issues.append(
                _err(
                    "CHECKSUM_MISMATCH",
                    f"declared checksum does not match content (actual {actual})",
                    where,
                )
            )

    codes: set[str] = set()
    for rule in pack.rules:
        if rule.code in codes:
            issues.append(
                _err("DUPLICATE_RULE_CODE", f"duplicate rule code '{rule.code}'", where)
            )
        codes.add(rule.code)
        _validate_rule(rule, where=f"{where}/{rule.code}", context=context, pack=pack, issues=issues)

    _validate_groups(pack, where=where, issues=issues)
    return tuple(issues)


def validate_manifest(
    manifest: ManifestSpec,
    packs: Sequence[PackSpec],
    *,
    location: str = "manifest.yaml",
) -> tuple[ValidationIssue, ...]:
    issues: list[ValidationIssue] = []
    by_key = {(p.pack_id, p.version): p for p in packs}

    for certificate_type, version in sorted(manifest.current.items()):
        pack = by_key.get((certificate_type, version))
        if pack is None:
            issues.append(
                _err(
                    "MANIFEST_MISSING_PACK",
                    f"manifest points {certificate_type.value} at missing version '{version}'",
                    location,
                )
            )
        elif pack.status is PackStatus.SYNTHETIC:
            issues.append(
                _err(
                    "MANIFEST_REFERENCES_SYNTHETIC",
                    f"manifest must never publish a synthetic pack "
                    f"({certificate_type.value} {version})",
                    location,
                )
            )

    issued_keys: set[tuple[str, str]] = set()
    for record in manifest.issued:
        key = (record.pack_id, record.version)
        issued_keys.add((record.pack_id.value, record.version))
        pack = by_key.get(key)
        if pack is None:
            issues.append(
                _warn(
                    "ISSUED_UNKNOWN_PACK",
                    f"issued record for missing pack {record.pack_id.value} {record.version}",
                    location,
                )
            )
            continue
        if pack.status is not PackStatus.VERIFIED:
            issues.append(
                _err(
                    "ISSUED_NOT_VERIFIED",
                    f"issued record for {record.pack_id.value} {record.version} but the pack "
                    f"is {pack.status.value}",
                    location,
                )
            )
        actual = pack_checksum(pack.model_dump(mode="json", exclude_none=True))
        if actual != record.checksum:
            issues.append(
                _err(
                    "ISSUED_CHECKSUM_MISMATCH",
                    f"{record.pack_id.value} {record.version} content changed after issue "
                    f"(expected {record.checksum}, got {actual})",
                    location,
                )
            )

    for pack in packs:
        if pack.status is PackStatus.VERIFIED:
            if (pack.pack_id.value, pack.version) not in issued_keys:
                issues.append(
                    _err(
                        "VERIFIED_PACK_NOT_ISSUED",
                        f"verified pack {pack.pack_id.value} {pack.version} is missing from "
                        "manifest issued[]; verified content must be frozen",
                        location,
                    )
                )

    return tuple(issues)


def validate_repository(
    packs: Sequence[PackSpec],
    contexts: Sequence[tuple[PackSpec, PackContext]],
    manifest: ManifestSpec,
) -> ValidationReport:
    issues: list[ValidationIssue] = []
    for pack, context in contexts:
        issues.extend(validate_pack(pack, context))

    seen: dict[tuple[str, str], int] = {}
    for pack in packs:
        key = (pack.pack_id.value, pack.version)
        seen[key] = seen.get(key, 0) + 1
    for (pack_id, version), count in sorted(seen.items()):
        if count > 1:
            issues.append(
                _err(
                    "DUPLICATE_PACK",
                    f"{pack_id} {version} is declared {count} times",
                    "rulesets/",
                )
            )

    issues.extend(validate_manifest(manifest, packs))
    return ValidationReport(tuple(issues))


def iter_issues(*groups: Iterable[ValidationIssue]) -> tuple[ValidationIssue, ...]:
    flat: list[ValidationIssue] = []
    for group in groups:
        flat.extend(group)
    return tuple(flat)
