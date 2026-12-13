"""Canonical serialisation and SHA-256 checksums.

The checksum covers *semantic* content: a re-indented or re-commented YAML file keeps its
checksum, a changed requirement does not. The consequence, accepted deliberately, is that
comments must never carry normative meaning: the checksum cannot see them.

``bundle_digest`` folds the catalog, the source registry and every pack checksum into one
value, so a stored checklist can be tied to the exact content that produced it.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any, Iterable, Mapping

CHECKSUM_PREFIX = "sha256:"

# Fields excluded from a pack's semantic checksum.
_NON_SEMANTIC_KEYS = frozenset({"expected_checksum", "checksum"})


def canonical_json(value: Any) -> str:
    return json.dumps(
        value,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        default=str,
    )


def sha256_hex(value: str | bytes) -> str:
    payload = value.encode("utf-8") if isinstance(value, str) else value
    return hashlib.sha256(payload).hexdigest()


def digest(value: Any) -> str:
    return CHECKSUM_PREFIX + sha256_hex(canonical_json(value))


def _strip_non_semantic(payload: Any) -> Any:
    if isinstance(payload, Mapping):
        return {
            key: _strip_non_semantic(val)
            for key, val in payload.items()
            if key not in _NON_SEMANTIC_KEYS
        }
    if isinstance(payload, (list, tuple)):
        return [_strip_non_semantic(item) for item in payload]
    return payload


def pack_checksum(pack_payload: Mapping[str, Any]) -> str:
    """Checksum of a pack's semantic content, ignoring checksum bookkeeping fields."""
    return digest(_strip_non_semantic(pack_payload))


def bundle_digest(
    *,
    catalog_checksum: str,
    sources_checksum: str,
    packs: Iterable[tuple[str, str, str]],
) -> str:
    """One digest over (catalog, sources, every (pack_id, version, checksum))."""
    entries = sorted(
        ({"pack_id": pid, "version": ver, "checksum": cs} for pid, ver, cs in packs),
        key=lambda entry: (entry["pack_id"], entry["version"]),
    )
    return digest(
        {
            "catalog": catalog_checksum,
            "sources": sources_checksum,
            "packs": entries,
        }
    )
