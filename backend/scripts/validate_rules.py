"""Validate the rule tree and print a report.

Usage (from backend/):
    ..\\.venv\\Scripts\\python.exe -m scripts.validate_rules

Exit code 1 if any gate fails. Synthetic fixtures are included in the report so they are
validated too, but they are listed separately: production loading never sees them.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.rules.errors import RulePackError  # noqa: E402
from app.rules.loader import load_repository  # noqa: E402


def main() -> int:
    try:
        repo = load_repository(include_synthetic=True)
    except RulePackError as exc:
        for issue in exc.report.issues:
            print(f"{issue.severity.upper():7} {issue.code:34} {issue.message}  [{issue.location}]")
        return 1

    print(f"catalog   : {len(repo.catalog)} documents  {repo.catalog.checksum}")
    print(
        f"sources   : {len(repo.sources)} production, "
        f"{len(repo.fixture_sources)} synthetic fixture"
    )
    print(f"manifest  : " + ", ".join(f"{k.value}={v}" for k, v in sorted(repo.manifest.current.items())))
    print()
    print("production packs (served by the API):")
    for pack in repo.all_packs():
        print(
            f"  {pack.certificate_type.value:10} {pack.version:10} {pack.status.value:10} "
            f"rules={len(pack.rules):2} verified={pack.status.value == 'verified'} "
            f"{repo.checksum_of(pack)}"
        )
    print()
    print("synthetic fixtures (test only, unreachable in production):")
    for certificate_type, pack in sorted(repo.synthetic_packs.items(), key=lambda kv: kv[0].value):
        print(
            f"  {certificate_type.value:10} {pack.version:20} {pack.status.value:10} "
            f"rules={len(pack.rules):2} {repo.checksum_of(pack)}"
        )
    print()
    print(f"bundle digest: {repo.bundle_digest}")
    print(f"validation   : ok={repo.report.ok} errors={len(repo.report.errors)} "
          f"warnings={len(repo.report.warnings)}")
    for issue in repo.report.warnings:
        print(f"  WARN {issue.code}: {issue.message}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
