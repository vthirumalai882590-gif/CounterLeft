"""Citation registry.

A rule may only cite a source id that resolves here. Real sources are http(s) URLs with a
publisher and a retrieval date; synthetic fixtures use the ``synthetic://`` scheme and are
flagged, so a verified pack can never cite one.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Mapping

import yaml
from pydantic import ValidationError

from app.domain.checklist import Citation
from app.rules.checksum import digest
from app.rules.errors import ERROR, RulePackError, ValidationIssue
from app.rules.schemas import SourceEntry, SourcesFile


@dataclass(frozen=True)
class SourceRegistry:
    entries: Mapping[str, SourceEntry]
    checksum: str

    def get(self, source_id: str) -> SourceEntry | None:
        return self.entries.get(source_id)

    def ids(self) -> tuple[str, ...]:
        return tuple(sorted(self.entries))

    def synthetic_ids(self) -> frozenset[str]:
        return frozenset(sid for sid, entry in self.entries.items() if entry.is_synthetic)

    def citation(self, source_id: str) -> Citation:
        entry = self.entries[source_id]
        return Citation(
            source_id=entry.id,
            title=entry.title,
            publisher=entry.publisher,
            url=entry.url,
            section_ref=entry.section_ref,
            retrieved_on=entry.retrieved_on,
            is_synthetic=entry.is_synthetic,
        )

    def __contains__(self, source_id: object) -> bool:
        return source_id in self.entries

    def __len__(self) -> int:
        return len(self.entries)


def load_sources(path: Path) -> SourceRegistry:
    if not path.is_file():
        raise RulePackError(
            [ValidationIssue(ERROR, "SOURCES_MISSING", "source registry not found", str(path))]
        )

    try:
        payload = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        parsed = SourcesFile.model_validate(payload)
    except (ValidationError, yaml.YAMLError) as exc:
        raise RulePackError(
            [
                ValidationIssue(
                    ERROR,
                    "SOURCES_SCHEMA_INVALID",
                    f"source registry does not match the schema: {exc}",
                    str(path),
                )
            ]
        ) from exc

    entries: dict[str, SourceEntry] = {}
    issues: list[ValidationIssue] = []
    for entry in parsed.sources:
        if entry.id in entries:
            issues.append(
                ValidationIssue(
                    ERROR, "SOURCES_DUPLICATE_ID", f"duplicate source id '{entry.id}'", str(path)
                )
            )
            continue
        entries[entry.id] = entry
    if issues:
        raise RulePackError(issues)

    checksum = digest(
        {
            "schema_version": parsed.schema_version,
            "sources": [entries[sid].model_dump(mode="json") for sid in sorted(entries)],
        }
    )
    return SourceRegistry(entries=entries, checksum=checksum)


def empty_registry() -> SourceRegistry:
    return SourceRegistry(entries={}, checksum=digest({"sources": []}))
