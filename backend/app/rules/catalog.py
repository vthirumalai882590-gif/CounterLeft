"""Canonical document catalog.

This is vocabulary, not claims. A catalog entry says "this kind of document exists and here
is what it is called in English and Tamil". It says nothing about when a citizen needs it.
The only way a document reaches a checklist is a rule in a pack that names it.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Mapping

import yaml
from pydantic import ValidationError

from app.rules.checksum import canonical_json, digest
from app.rules.errors import ERROR, RulePackError, ValidationIssue
from app.rules.schemas import DocumentCatalogFile, DocumentEntry


@dataclass(frozen=True)
class DocumentCatalog:
    entries: Mapping[str, DocumentEntry]
    checksum: str

    def get(self, document_id: str) -> DocumentEntry | None:
        return self.entries.get(document_id)

    def require(self, document_id: str) -> DocumentEntry:
        entry = self.entries.get(document_id)
        if entry is None:
            raise KeyError(f"document '{document_id}' is not in the catalog")
        return entry

    def ids(self) -> tuple[str, ...]:
        return tuple(sorted(self.entries))

    def __contains__(self, document_id: object) -> bool:
        return document_id in self.entries

    def __len__(self) -> int:
        return len(self.entries)


def load_catalog(path: Path) -> DocumentCatalog:
    if not path.is_file():
        raise RulePackError(
            [ValidationIssue(ERROR, "CATALOG_MISSING", "catalog file not found", str(path))]
        )

    try:
        payload = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        parsed = DocumentCatalogFile.model_validate(payload)
    except (ValidationError, yaml.YAMLError) as exc:
        raise RulePackError(
            [
                ValidationIssue(
                    ERROR,
                    "CATALOG_SCHEMA_INVALID",
                    f"catalog does not match the schema: {exc}",
                    str(path),
                )
            ]
        ) from exc

    entries: dict[str, DocumentEntry] = {}
    issues: list[ValidationIssue] = []
    for entry in parsed.documents:
        if entry.id in entries:
            issues.append(
                ValidationIssue(
                    ERROR, "CATALOG_DUPLICATE_ID", f"duplicate document id '{entry.id}'", str(path)
                )
            )
            continue
        entries[entry.id] = entry
    if issues:
        raise RulePackError(issues)

    checksum = digest(
        {
            "schema_version": parsed.schema_version,
            "documents": [
                entries[document_id].model_dump(mode="json") for document_id in sorted(entries)
            ],
        }
    )
    return DocumentCatalog(entries=entries, checksum=checksum)


def empty_catalog() -> DocumentCatalog:
    """An empty catalog for tests that exercise a single gate."""
    return DocumentCatalog(entries={}, checksum=digest({"documents": []}))


__all__ = ["DocumentCatalog", "load_catalog", "empty_catalog", "canonical_json"]
