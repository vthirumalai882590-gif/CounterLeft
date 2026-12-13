"""Requirement specifications as authored in a pack.

A requirement carries a *level*, never a necessity verdict. Necessity is computed at
evaluation time (REQUIRED / UNCERTAIN / NOT_REQUIRED), which is what keeps an UNKNOWN
condition out of the "you must bring this" list.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.domain.conditions import Condition
from app.domain.enums import RequirementLevel


class RequirementSpec(BaseModel):
    """One document a rule asks for, with the conditions attached to it."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    document: str = Field(pattern=r"^[a-z][a-z0-9_]{1,63}$")
    level: RequirementLevel
    # Alternative groups: the citizen satisfies the group with any one member.
    group: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9_]{1,63}$")
    # Only meaningful on a conditional requirement.
    when: Condition | None = None
    frequency: str | None = None
    note_en: str | None = None
    note_ta: str | None = None
    ordinal: int = 0


class RuleSpec(BaseModel):
    """A rule: a condition, and the documents it asks for when that condition holds."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    code: str = Field(pattern=r"^[a-z][a-z0-9_]{3,63}$")
    title_en: str = ""
    title_ta: str = ""
    when: Condition
    clarify: dict[str, str] | None = None
    sources: tuple[str, ...] = ()
    requires: tuple[RequirementSpec, ...]
