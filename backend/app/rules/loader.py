"""Discovery, validation and caching of the rule tree.

Production loading is deliberately blind to ``rulesets/_synthetic/``: fixtures are loaded
only when a caller explicitly asks (``include_synthetic=True``), which the API only honours
for a local/test environment with ``ALLOW_SYNTHETIC_RULES=1``. Two independent guards make
that safe: the path exclusion here, and the validator's SYNTHETIC_OUTSIDE_SYNTHETIC_DIR
gate, which fails the build if a synthetic pack is moved into a production directory.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Mapping

import yaml
from pydantic import ValidationError

from app.core.config import BACKEND_DIR
from app.domain.enums import CertificateType, PackStatus
from app.rules.catalog import DocumentCatalog, load_catalog
from app.rules.checksum import bundle_digest as compute_bundle_digest
from app.rules.checksum import digest, pack_checksum
from app.rules.errors import ERROR, RulePackError, ValidationIssue, ValidationReport
from app.rules.reviews import ReviewLedger, load_reviews
from app.rules.schemas import ManifestSpec, PackSpec
from app.rules.sources import SourceRegistry, load_sources
from app.rules.validator import PackContext, validate_repository

RULESETS_DIR = BACKEND_DIR / "app" / "rulesets"
SYNTHETIC_DIR_NAME = "_synthetic"
_NON_PACK_DIRS = frozenset({"catalog", SYNTHETIC_DIR_NAME})


@dataclass(frozen=True)
class RuleRepository:
    rulesets_dir: Path
    catalog: DocumentCatalog
    sources: SourceRegistry          # production registry only (public /sources)
    fixture_sources: SourceRegistry  # synthetic fixture registry only
    citation_sources: SourceRegistry  # merged: what evaluation resolves citations against
    reviews: ReviewLedger
    manifest: ManifestSpec
    packs: Mapping[tuple[CertificateType, str], PackSpec]
    synthetic_packs: Mapping[CertificateType, PackSpec]
    checksums: Mapping[tuple[str, str], str]
    bundle_digest: str
    report: ValidationReport

    def current_version(self, certificate_type: CertificateType) -> str | None:
        return self.manifest.current.get(certificate_type)

    def current_pack(self, certificate_type: CertificateType) -> PackSpec | None:
        version = self.current_version(certificate_type)
        if version is None:
            return None
        return self.packs.get((certificate_type, version))

    def pack(self, certificate_type: CertificateType, version: str) -> PackSpec | None:
        return self.packs.get((certificate_type, version))

    def synthetic_pack(self, certificate_type: CertificateType) -> PackSpec | None:
        return self.synthetic_packs.get(certificate_type)

    def all_packs(self) -> tuple[PackSpec, ...]:
        return tuple(self.packs[key] for key in sorted(self.packs, key=lambda k: (k[0].value, k[1])))

    def checksum_of(self, pack: PackSpec) -> str:
        return self.checksums[(pack.pack_id.value, pack.version)]

    def verified_count(self) -> int:
        return sum(1 for pack in self.all_packs() if pack.status is PackStatus.VERIFIED)


def _read_yaml(path: Path) -> dict:
    payload = yaml.safe_load(path.read_text(encoding="utf-8"))
    return payload or {}


def _parse_pack(path: Path) -> PackSpec:
    try:
        return PackSpec.model_validate(_read_yaml(path))
    except (ValidationError, yaml.YAMLError) as exc:
        raise RulePackError(
            [
                ValidationIssue(
                    ERROR,
                    "PACK_SCHEMA_INVALID",
                    f"pack does not match the schema: {exc}",
                    str(path),
                )
            ]
        ) from exc


def _parse_manifest(path: Path) -> ManifestSpec:
    try:
        return ManifestSpec.model_validate(_read_yaml(path))
    except (ValidationError, yaml.YAMLError) as exc:
        raise RulePackError(
            [
                ValidationIssue(
                    ERROR,
                    "MANIFEST_SCHEMA_INVALID",
                    f"manifest does not match the schema: {exc}",
                    str(path),
                )
            ]
        ) from exc


def _merge_registries(primary: SourceRegistry, extra: SourceRegistry) -> SourceRegistry:
    """Production sources first, then fixtures. Used for validation and citation lookup."""
    entries = dict(primary.entries)
    for source_id, entry in extra.entries.items():
        entries.setdefault(source_id, entry)
    checksum = digest(
        {"sources": [entries[sid].model_dump(mode="json") for sid in sorted(entries)]}
    )
    return SourceRegistry(entries=entries, checksum=checksum)


def _production_pack_paths(root: Path) -> list[Path]:
    paths: list[Path] = []
    for directory in sorted(root.iterdir()):
        if not directory.is_dir() or directory.name in _NON_PACK_DIRS:
            continue
        paths.extend(sorted(directory.glob("*.yaml")))
    return paths


def _synthetic_pack_paths(root: Path) -> list[Path]:
    synthetic_dir = root / SYNTHETIC_DIR_NAME
    if not synthetic_dir.is_dir():
        return []
    return [p for p in sorted(synthetic_dir.glob("*.yaml")) if p.name != "sources.yaml"]


def load_repository(
    root: Path | str = RULESETS_DIR,
    *,
    include_synthetic: bool = False,
    strict: bool = True,
) -> RuleRepository:
    root = Path(root)

    catalog = load_catalog(root / "catalog" / "documents.yaml")
    sources = load_sources(root / "sources.yaml")
    reviews = load_reviews(root / "reviews.yaml")
    manifest = _parse_manifest(root / "manifest.yaml")

    fixture_path = root / SYNTHETIC_DIR_NAME / "sources.yaml"
    fixture_sources = (
        load_sources(fixture_path) if fixture_path.is_file() else SourceRegistry(entries={}, checksum=sources.checksum)
    )
    citation_sources = _merge_registries(sources, fixture_sources)

    production_paths = _production_pack_paths(root)
    synthetic_paths = _synthetic_pack_paths(root) if include_synthetic else []

    packs: dict[tuple[CertificateType, str], PackSpec] = {}
    synthetic_packs: dict[CertificateType, PackSpec] = {}
    checksums: dict[tuple[str, str], str] = {}
    contexts: list[tuple[PackSpec, PackContext]] = []

    for path in production_paths:
        pack = _parse_pack(path)
        key = (pack.certificate_type, pack.version)
        packs[key] = pack
        checksums[(pack.pack_id.value, pack.version)] = pack_checksum(
            pack.model_dump(mode="json", exclude_none=True)
        )
        contexts.append(
            (
                pack,
                PackContext(
                    catalog=catalog,
                    sources=citation_sources,
                    reviews=reviews,
                    in_synthetic_dir=False,
                    location=str(path.relative_to(root)),
                ),
            )
        )

    for path in synthetic_paths:
        pack = _parse_pack(path)
        synthetic_packs[pack.certificate_type] = pack
        checksums[(pack.pack_id.value, pack.version)] = pack_checksum(
            pack.model_dump(mode="json", exclude_none=True)
        )
        contexts.append(
            (
                pack,
                PackContext(
                    catalog=catalog,
                    sources=citation_sources,
                    reviews=reviews,
                    in_synthetic_dir=True,
                    location=str(path.relative_to(root)),
                ),
            )
        )

    # Fixtures are validated, but they never enter `packs`: production listing and pack
    # selection only ever see real (draft / verified / retired) packs.
    validation_packs = list(packs.values()) + list(synthetic_packs.values())

    report = validate_repository(
        packs=validation_packs,
        contexts=contexts,
        manifest=manifest,
    )
    if not report.ok and strict:
        raise RulePackError(report.issues)

    digest = compute_bundle_digest(
        catalog_checksum=catalog.checksum,
        sources_checksum=citation_sources.checksum,
        packs=[
            (pack.pack_id.value, pack.version, checksums[(pack.pack_id.value, pack.version)])
            for pack in validation_packs
        ],
    )


    return RuleRepository(
        rulesets_dir=root,
        catalog=catalog,
        sources=sources,
        fixture_sources=fixture_sources,
        citation_sources=citation_sources,
        reviews=reviews,
        manifest=manifest,
        packs=packs,
        synthetic_packs=synthetic_packs,
        checksums=checksums,
        bundle_digest=digest,
        report=report,
    )


@lru_cache(maxsize=2)
def get_repository(include_synthetic: bool = False) -> RuleRepository:
    """Cached repository. Production callers use the default (fixtures unreachable)."""
    return load_repository(include_synthetic=include_synthetic)


def clear_repository_cache() -> None:
    get_repository.cache_clear()
