"""Machine-readable rule-pack failures.

Every gate reports a stable code so tests, the health endpoint and the API can all speak
about the same thing without parsing prose.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable

ERROR = "error"
WARNING = "warning"


@dataclass(frozen=True)
class ValidationIssue:
    severity: str
    code: str
    message: str
    location: str = ""

    def as_dict(self) -> dict[str, str]:
        return {
            "severity": self.severity,
            "code": self.code,
            "message": self.message,
            "location": self.location,
        }


@dataclass(frozen=True)
class ValidationReport:
    issues: tuple[ValidationIssue, ...] = ()

    @property
    def errors(self) -> tuple[ValidationIssue, ...]:
        return tuple(i for i in self.issues if i.severity == ERROR)

    @property
    def warnings(self) -> tuple[ValidationIssue, ...]:
        return tuple(i for i in self.issues if i.severity == WARNING)

    @property
    def ok(self) -> bool:
        return not self.errors

    def codes(self) -> set[str]:
        return {i.code for i in self.errors}

    def messages(self) -> list[str]:
        return [f"{i.code}: {i.message}" for i in self.errors]


class RulePackError(Exception):
    """Raised when the rule tree cannot be trusted. Carries every issue found."""

    def __init__(self, issues: Iterable[ValidationIssue]) -> None:
        self.report = ValidationReport(tuple(issues))
        summary = "; ".join(self.report.messages()) or "rule packs failed validation"
        super().__init__(summary)
