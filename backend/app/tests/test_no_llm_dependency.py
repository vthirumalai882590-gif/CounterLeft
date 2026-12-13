import ast
from pathlib import Path

from app.core.config import BACKEND_DIR

FORBIDDEN_IMPORTS = frozenset(
    {
        "adaption",
        "openai",
        "anthropic",
        "httpx",
        "requests",
        "urllib",
        "aiohttp",
        "app.llm",
    }
)


def test_domain_and_rules_have_no_llm_or_network_dependencies():
    for subdir in ("domain", "rules"):
        root = BACKEND_DIR / "app" / subdir
        for path in root.rglob("*.py"):
            tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        top = alias.name.split(".")[0]
                        assert alias.name not in FORBIDDEN_IMPORTS and top not in FORBIDDEN_IMPORTS, (
                            f"{path} imports forbidden module {alias.name}"
                        )
                elif isinstance(node, ast.ImportFrom) and node.module:
                    top = node.module.split(".")[0]
                    assert (
                        node.module not in FORBIDDEN_IMPORTS
                        and top not in FORBIDDEN_IMPORTS
                        and not node.module.startswith("app.llm")
                    ), f"{path} imports forbidden module {node.module}"
