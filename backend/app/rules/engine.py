"""The deterministic evaluator.

Pure function of (profile, pack, catalog, sources, evaluated_at). No clock, no network, no
LLM, no randomness -- ``tests/test_no_llm_dependency.py`` enforces that by scanning imports.

Resolution of the UNKNOWN / "possibly required" tension
------------------------------------------------------
Necessity is tri-state and computed per document:

    rule TRUE, requirement unconditional        -> REQUIRED
    rule TRUE, conditional's own when TRUE      -> REQUIRED
    rule TRUE, conditional's own when FALSE     -> not emitted at all
    rule TRUE, conditional's own when UNKNOWN   -> UNCERTAIN
    rule UNKNOWN                                -> UNCERTAIN
    rule FALSE                                  -> not emitted at all

REQUIRED documents go in ``requirements``. UNCERTAIN documents go in
``uncertain_requirements`` together with the fields that would settle them, and are never
counted as required. So an unanswered question can surface as information plus a question,
but it can never become a mandatory item.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

from app.domain.checklist import (
    ChecklistItem,
    Citation,
    ClarificationQuestion,
    Disclosures,
    EvaluationResult,
    RequirementGroup,
    RulesetRef,
    UncertainItem,
)
from app.domain.conditions import evaluate, unresolved_fields
from app.domain.enums import (
    CertificateType,
    EvaluationStatus,
    PackStatus,
    RequirementLevel,
    Truth,
)
from app.domain.profile import PROFILE_FIELDS, Profile
from app.domain.requirements import RequirementSpec
from app.rules.catalog import DocumentCatalog
from app.rules.checksum import pack_checksum
from app.rules.schemas import PackSpec
from app.rules.sources import SourceRegistry

_LEVEL_RANK = {
    RequirementLevel.MANDATORY: 0,
    RequirementLevel.CONDITIONAL: 1,
    RequirementLevel.ALTERNATIVE: 2,
}

NO_RULES_MESSAGE = (
    "No rule content is published for this certificate yet. "
    "This is not a statement that no documents are needed."
)


@dataclass
class _Aggregate:
    document_id: str
    level: RequirementLevel
    group_id: str | None = None
    rule_codes: set[str] = field(default_factory=set)
    source_ids: set[str] = field(default_factory=set)
    frequency: str | None = None
    note_en: str | None = None
    note_ta: str | None = None
    ordinal: int = 0
    unresolved: set[str] = field(default_factory=set)


def _merge(
    target: dict[str, _Aggregate],
    spec: RequirementSpec,
    *,
    rule_code: str,
    source_ids: set[str],
    unresolved: tuple[str, ...] = (),
) -> None:
    existing = target.get(spec.document)
    if existing is None:
        target[spec.document] = _Aggregate(
            document_id=spec.document,
            level=spec.level,
            group_id=spec.group,
            rule_codes={rule_code},
            source_ids=set(source_ids),
            frequency=spec.frequency,
            note_en=spec.note_en,
            note_ta=spec.note_ta,
            ordinal=spec.ordinal,
            unresolved=set(unresolved),
        )
        return

    if _LEVEL_RANK[spec.level] < _LEVEL_RANK[existing.level]:
        existing.level = spec.level
        existing.group_id = spec.group if spec.level is RequirementLevel.ALTERNATIVE else None
        existing.frequency = spec.frequency or existing.frequency
        existing.note_en = spec.note_en or existing.note_en
        existing.note_ta = spec.note_ta or existing.note_ta
        existing.ordinal = spec.ordinal
    elif (
        existing.level is RequirementLevel.ALTERNATIVE
        and existing.group_id is None
        and spec.group is not None
    ):
        existing.group_id = spec.group

    existing.rule_codes.add(rule_code)
    existing.source_ids.update(source_ids)
    existing.unresolved.update(unresolved)


def _citations(source_ids: set[str], sources: SourceRegistry) -> tuple[Citation, ...]:
    citations: list[Citation] = []
    for source_id in sorted(source_ids):
        if source_id in sources:
            citations.append(sources.citation(source_id))
    return tuple(citations)


def _ruleset_ref(pack: PackSpec, bundle_digest: str) -> RulesetRef:
    return RulesetRef(
        pack_id=pack.pack_id.value,
        certificate_type=pack.certificate_type,
        version=pack.version,
        status=pack.status.value,
        verified=pack.status is PackStatus.VERIFIED,
        verified_by=pack.verified_by,
        verified_at=pack.verified_at,
        checksum=pack_checksum(pack.model_dump(mode="json", exclude_none=True)),
        bundle_digest=bundle_digest,
    )


def disclosures_for(pack: PackSpec | None) -> Disclosures:
    return Disclosures(
        synthetic_rules=bool(pack is not None and pack.status is PackStatus.SYNTHETIC),
        verified_rules=bool(pack is not None and pack.status is PackStatus.VERIFIED),
    )


def evaluate_pack(
    *,
    profile: Profile,
    pack: PackSpec,
    catalog: DocumentCatalog,
    sources: SourceRegistry,
    bundle_digest: str,
    evaluated_at: datetime,
) -> EvaluationResult:
    answers = profile.answers()
    ruleset = _ruleset_ref(pack, bundle_digest)
    disclosures = disclosures_for(pack)

    if not pack.rules:
        return EvaluationResult(
            status=EvaluationStatus.NO_RULES_PUBLISHED,
            certificate_type=pack.certificate_type,
            ruleset=ruleset,
            disclosures=disclosures,
            message=NO_RULES_MESSAGE,
            evaluated_at=evaluated_at,
        )

    required: dict[str, _Aggregate] = {}
    uncertain: dict[str, _Aggregate] = {}
    questions: dict[str, set[str]] = {}
    group_required: dict[str, set[str]] = {}
    group_uncertain: dict[str, set[str]] = {}
    unknown_fields: set[str] = set()

    for rule in pack.rules:
        source_ids = set(rule.sources or pack.sources)
        truth = evaluate(rule.when, answers)

        if truth is Truth.FALSE:
            continue

        if truth is Truth.UNKNOWN:
            fields = unresolved_fields(rule.when, answers)
            unknown_fields.update(fields)
            for name in fields:
                questions.setdefault(name, set()).add(rule.code)
            for spec in rule.requires:
                _merge(
                    uncertain,
                    spec,
                    rule_code=rule.code,
                    source_ids=source_ids,
                    unresolved=fields,
                )
                if spec.level is RequirementLevel.ALTERNATIVE and spec.group:
                    group_uncertain.setdefault(spec.group, set()).add(spec.document)
            continue

        for spec in rule.requires:
            if spec.when is None:
                _merge(required, spec, rule_code=rule.code, source_ids=source_ids)
                if spec.level is RequirementLevel.ALTERNATIVE and spec.group:
                    group_required.setdefault(spec.group, set()).add(spec.document)
                continue

            spec_truth = evaluate(spec.when, answers)
            if spec_truth is Truth.TRUE:
                _merge(required, spec, rule_code=rule.code, source_ids=source_ids)
                if spec.level is RequirementLevel.ALTERNATIVE and spec.group:
                    group_required.setdefault(spec.group, set()).add(spec.document)
            elif spec_truth is Truth.UNKNOWN:
                fields = unresolved_fields(spec.when, answers)
                unknown_fields.update(fields)
                for name in fields:
                    questions.setdefault(name, set()).add(rule.code)
                _merge(
                    uncertain,
                    spec,
                    rule_code=rule.code,
                    source_ids=source_ids,
                    unresolved=fields,
                )
                if spec.level is RequirementLevel.ALTERNATIVE and spec.group:
                    group_uncertain.setdefault(spec.group, set()).add(spec.document)
            # FALSE: genuinely not needed, and no question is raised about it.

    # A document that is required by one rule is required, whatever another rule was unsure
    # about. Required always wins over uncertain.
    for document_id in list(uncertain):
        if document_id in required:
            required[document_id].unresolved.update(uncertain[document_id].unresolved)
            del uncertain[document_id]

    held = set(profile.documents_held)

    ordered_required = sorted(
        required.values(),
        key=lambda a: (_LEVEL_RANK[a.level], a.ordinal, a.document_id),
    )
    items: list[ChecklistItem] = []
    for aggregate in ordered_required:
        entry = catalog.require(aggregate.document_id)
        items.append(
            ChecklistItem(
                document_id=aggregate.document_id,
                name_en=entry.name_en,
                name_ta=entry.name_ta,
                is_identity=entry.is_identity,
                level=aggregate.level,
                group_id=aggregate.group_id,
                rule_codes=tuple(sorted(aggregate.rule_codes)),
                citations=_citations(aggregate.source_ids, sources),
                frequency=aggregate.frequency,
                note_en=aggregate.note_en,
                note_ta=aggregate.note_ta,
            )
        )

    uncertain_items: list[UncertainItem] = []
    for aggregate in sorted(uncertain.values(), key=lambda a: a.document_id):
        entry = catalog.require(aggregate.document_id)
        uncertain_items.append(
            UncertainItem(
                document_id=aggregate.document_id,
                name_en=entry.name_en,
                name_ta=entry.name_ta,
                level=aggregate.level,
                group_id=aggregate.group_id,
                rule_codes=tuple(sorted(aggregate.rule_codes)),
                unresolved_fields=tuple(sorted(aggregate.unresolved)),
            )
        )

    group_ids = sorted(set(group_required) | set(group_uncertain))
    groups = tuple(
        RequirementGroup(
            group_id=group_id,
            any_of=tuple(sorted(group_required.get(group_id, set()) | group_uncertain.get(group_id, set()))),
            required_members=tuple(sorted(group_required.get(group_id, set()))),
            uncertain_members=tuple(sorted(group_uncertain.get(group_id, set()))),
            satisfied_by_profile=bool(group_required.get(group_id, set()) & held),
        )
        for group_id in group_ids
    )

    rule_by_code = {rule.code: rule for rule in pack.rules}
    question_list: list[ClarificationQuestion] = []
    for name in sorted(questions):
        spec = PROFILE_FIELDS.get(name)
        codes = tuple(sorted(questions[name]))
        clarify_en: str | None = None
        clarify_ta: str | None = None
        if len(codes) == 1:
            clarify = rule_by_code[codes[0]].clarify or {}
            clarify_en = clarify.get("en")
            clarify_ta = clarify.get("ta")
        if spec is None:
            options: tuple[str, ...] = ()
            question_en = clarify_en or name
            question_ta = clarify_ta or name
        else:
            options = spec.values if spec.values else (catalog.ids() if name == "documents_held" else ())
            question_en = clarify_en or spec.question_en
            question_ta = clarify_ta or spec.question_ta
        question_list.append(
            ClarificationQuestion(
                field=name,
                question_en=question_en,
                question_ta=question_ta,
                options=options,
                affects_rule_codes=codes,
            )
        )

    return EvaluationResult(
        status=EvaluationStatus.OK,
        certificate_type=pack.certificate_type,
        ruleset=ruleset,
        requirements=tuple(items),
        uncertain_requirements=tuple(uncertain_items),
        groups=groups,
        questions=tuple(question_list),
        unknown_fields=tuple(sorted(unknown_fields)),
        disclosures=disclosures,
        evaluated_at=evaluated_at,
    )


def without_rules(
    *,
    certificate_type: CertificateType,
    pack: PackSpec | None,
    bundle_digest: str,
    evaluated_at: datetime,
    message: str,
) -> EvaluationResult:
    """A result that explicitly carries no requirements and says why."""
    return EvaluationResult(
        status=EvaluationStatus.NO_VERIFIED_RULES,
        certificate_type=certificate_type,
        ruleset=_ruleset_ref(pack, bundle_digest) if pack is not None else None,
        disclosures=disclosures_for(pack),
        message=message,
        evaluated_at=evaluated_at,
    )
