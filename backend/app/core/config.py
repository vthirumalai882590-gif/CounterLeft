"""Application settings.

The Adaption API key and the operator token are wrapped in ``SecretStr`` so they can
never be printed, logged or serialised by accident. ``public_summary()`` is the only
sanctioned way to expose configuration.

Paths are derived from ``__file__`` rather than the current working directory, so the
SQLite database resolves to the same absolute file whether uvicorn is started from the
repository root or from ``backend/``.
"""

from __future__ import annotations

from functools import lru_cache
import os
from pathlib import Path
import tempfile

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]   # ...\backend
PROJECT_ROOT = BACKEND_DIR.parent                    # ...\Counter
DATA_DIR = PROJECT_ROOT / "data"


def default_database_url() -> str:
    """Absolute SQLite URL; uses writable temp directory on Vercel serverless."""
    if os.getenv("VERCEL"):
        return "sqlite:///" + (Path(tempfile.gettempdir()) / "counterslot.db").as_posix()
    return "sqlite:///" + (DATA_DIR / "counterslot.db").as_posix()


def _env_files() -> tuple[Path, ...]:
    """Locate .env without hard-coding a working directory.

    A missing .env is not an error: the app degrades to the lexicon parser, and tests
    construct ``Settings(_env_file=None)`` so they never read the developer's real .env.
    """
    return tuple(p for p in (BACKEND_DIR / ".env", PROJECT_ROOT / ".env") if p.is_file())


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_env_files() or None,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "CounterSlot AI"
    app_env: str = "local"
    version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"

    adaption_api_key: SecretStr | None = None
    adaption_model: str = "qwen3.5-397b"
    adaption_base_url: str | None = None
    llm_timeout_seconds: float = 8.0

    # Synthetic rule fixtures are test material only. Off by default, and the API refuses
    # them outside a local/test environment even when this is on.
    allow_synthetic_rules: bool = False

    operator_token: SecretStr | None = None

    database_url: str = Field(default_factory=default_database_url)
    timezone: str = "Asia/Kolkata"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def llm_configured(self) -> bool:
        if self.adaption_api_key is None:
            return False
        raw = self.adaption_api_key.get_secret_value().strip()
        return bool(raw) and not raw.lower().startswith("your_")

    def public_summary(self) -> dict[str, object]:
        """Everything safe to log. Never contains a secret value."""
        return {
            "app_env": self.app_env,
            "version": self.version,
            "llm_configured": self.llm_configured,
            "llm_model": self.adaption_model if self.llm_configured else None,
            "operator_auth_configured": self.operator_token is not None,
            "allow_synthetic_rules": self.allow_synthetic_rules,
            "database_url_scheme": self.database_url.split(":", 1)[0],
            "timezone": self.timezone,
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()
