"""Rule-pack loading, validation and evaluation.

Nothing in this package imports the LLM adapter, an HTTP client, the clock or a random
source: ``tests/test_no_llm_dependency.py`` scans the AST and fails the build if that
changes. The engine is a pure function of (profile, pack, catalog, sources).
"""

from __future__ import annotations
