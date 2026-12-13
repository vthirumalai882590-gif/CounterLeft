"""Human review ledger.

One record per (pack, version). This is the only place a reviewer name may exist: if a pack
claims ``status: verified`` the ledger must contain a matching approved record. Nothing in
the codebase writes to this file, and M1 ships it empty because no human has reviewed any
content yet.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import yaml
from pydantic import ValidationError

from app.domain.enums import CertificateType
from app.rules.checksum import digest
from app.rules.errors import ERROR, RulePackError, ValidationIssue
from app.rules.schemas import ReviewEntry, ReviewsFile

# Names that mean "nobody actually reviewed this". Rejected wherever they appear.
PLACEHOLDER_REVIEWERS = frozenset(
    {
        "test",
        "tests",
        "tbd",
        "todo",
        "admin",
        "administrator",
        "reviewer",
        "example",
        "sample",
        "n/a",
        "na",
        "none",
        "null",
        "placeholder",
        "xxx",
        "ai",
        "llm",
        "model",
        "openai",
        "adaption",
        "oxcode",
    }
)


def is_placeholder_reviewer(name: str | None) -> bool:
    if not name:
        return True
    normalised = name.strip().lower()
    return normalised in PLACEHOLDER_REVIEWERS or len(normalised) < 3


@dataclass(frozen=True)
class ReviewLedger:
    entries: tuple[ReviewEntry, ...]
    checksum: str

    def find(self, pack_id: CertificateType, version: str) -> ReviewEntry | None:
        for entry in self.entries:
            if entry.pack_id == pack_id and entry.version == version:
                return entry
        return None

    def __len__(self) -> int:
        return len(self.entries)


def load_reviews(path: Path) -> ReviewLedger:
    if not path.is_file():
        raise RulePackError(
            [ValidationIssue(ERROR, "REVIEWS_MISSING", "review ledger not found", str(path))]
        )

    try:
        payload = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        parsed = ReviewsFile.model_validate(payload)
    except (ValidationError, yaml.YAMLError) as exc:
        raise RulePackError(
            [
                ValidationIssue(
                    ERROR,
                    "REVIEWS_SCHEMA_INVALID",
                    f"review ledger does not match the schema: {exc}",
                    str(path),
                )
            ]
        ) from exc

    issues: list[ValidationIssue] = []
    seen: set[tuple[str, str]] = set()
    for entry in parsed.reviews:
        key = (entry.pack_id.value, entry.version)
        if key in seen:
            issues.append(
                ValidationIssue(
                    ERROR,
                    "REVIEWS_DUPLICATE_ENTRY",
                    f"duplicate review record for {key[0]} {key[1]}",
                    str(path),
                )
            )
        seen.add(key)
    if issues:
        raise RulePackError(issues)

    checksum = digest(
        {
            "schema_version": parsed.schema_version,
            "reviews": sorted(
                (entry.model_dump(mode="json") for entry in parsed.reviews),
                key=lambda e: (e["pack_id"], e["version"]),
            ),
        }
    )
    return ReviewLedger(entries=tuple(parsed.reviews), checksum=checksum)


def empty_ledger() -> ReviewLedger:
    return ReviewLedger(entries=(), checksum=digest({"reviews": []}))
