"""Evaluation result DTOs.

Two lists exist on purpose:

* ``requirements`` - documents whose necessity evaluated to REQUIRED. Nothing else.
* ``uncertain_requirements`` - documents whose necessity is UNKNOWN because a question is
  unanswered. They are reported separately, with the fields that would resolve them, and
  are never counted as required.

That split resolves the apparent contradiction between "UNKNOWN must not become mandatory"
and "show the citizen what might be needed": a possibly-needed item is *information plus a
question*, not a checklist entry.
"""

from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict

from app.domain.enums import (
    CertificateType,
    EvaluationStatus,
    RequirementLevel,
)


class Citation(BaseModel):
    model_config = ConfigDict(frozen=True)

    source_id: str
    title: str
    publisher: str
    url: str
    section_ref: str | None = None
    retrieved_on: date | None = None
    is_synthetic: bool = False


class RulesetRef(BaseModel):
    """Which exact rule content produced this result. Returned on every evaluation."""

    model_config = ConfigDict(frozen=True)

    pack_id: str
    certificate_type: CertificateType
    version: str
    status: str
    verified: bool
    verified_by: str | None = None
    verified_at: date | None = None
    checksum: str
    bundle_digest: str


class ChecklistItem(BaseModel):
    model_config = ConfigDict(frozen=True)

    document_id: str
    name_en: str
    name_ta: str
    is_identity: bool
    level: RequirementLevel
    group_id: str | None = None
    rule_codes: tuple[str, ...] = ()
    citations: tuple[Citation, ...] = ()
    frequency: str | None = None
    note_en: str | None = None
    note_ta: str | None = None


class UncertainItem(BaseModel):
    model_config = ConfigDict(frozen=True)

    document_id: str
    name_en: str
    name_ta: str
    level: RequirementLevel
    group_id: str | None = None
    rule_codes: tuple[str, ...] = ()
    unresolved_fields: tuple[str, ...] = ()


class RequirementGroup(BaseModel):
    model_config = ConfigDict(frozen=True)

    group_id: str
    any_of: tuple[str, ...]
    required_members: tuple[str, ...]
    uncertain_members: tuple[str, ...]
    satisfied_by_profile: bool


class ClarificationQuestion(BaseModel):
    model_config = ConfigDict(frozen=True)

    field: str
    question_en: str
    question_ta: str
    options: tuple[str, ...] = ()
    affects_rule_codes: tuple[str, ...] = ()


class Disclosures(BaseModel):
    model_config = ConfigDict(frozen=True)

    synthetic_rules: bool
    verified_rules: bool
    ai_generated_requirements: bool = False
    informational_only: bool = True


class EvaluationResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    status: EvaluationStatus
    certificate_type: CertificateType
    ruleset: RulesetRef | None = None
    requirements: tuple[ChecklistItem, ...] = ()
    uncertain_requirements: tuple[UncertainItem, ...] = ()
    groups: tuple[RequirementGroup, ...] = ()
    questions: tuple[ClarificationQuestion, ...] = ()
    unknown_fields: tuple[str, ...] = ()
    disclosures: Disclosures
    message: str | None = None
    evaluated_at: datetime
