"""Configuration tests.

Every test builds ``Settings(_env_file=None)`` so it never reads the developer's real .env
file. Only explicitly monkeypatched environment variables are visible here.
"""

from pathlib import Path

import pytest
from sqlalchemy.engine import make_url

from app.core.config import PROJECT_ROOT, Settings, default_database_url, get_settings
from app.db.session import resolved_database_url


@pytest.fixture(autouse=True)
def _clear_settings_cache():
    yield
    get_settings.cache_clear()


def _settings(monkeypatch, **env: str) -> Settings:
    for name in (
        "ADAPTION_API_KEY",
        "ADAPTION_MODEL",
        "ADAPTION_BASE_URL",
        "OPERATOR_TOKEN",
        "DATABASE_URL",
        "CORS_ORIGINS",
        "APP_ENV",
    ):
        monkeypatch.delenv(name, raising=False)
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    return Settings(_env_file=None)


def test_missing_key_disables_llm_without_reading_dotenv(monkeypatch):
    settings = _settings(monkeypatch)
    assert settings.adaption_api_key is None
    assert settings.llm_configured is False


def test_present_key_is_configured_but_never_exposed(monkeypatch):
    settings = _settings(monkeypatch, ADAPTION_API_KEY="unit-test-placeholder")
    assert settings.llm_configured is True
    assert "unit-test-placeholder" not in str(settings.public_summary())
    assert "unit-test-placeholder" not in repr(settings)
    assert "unit-test-placeholder" not in settings.model_dump_json()


def test_dotenv_file_loads_adaption_api_key_without_exposure(tmp_path, monkeypatch):
    for name in ("ADAPTION_API_KEY", "ADAPTION_MODEL"):
        monkeypatch.delenv(name, raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text("ADAPTION_API_KEY=dotenv-test-key-123\nADAPTION_MODEL=qwen3.5-397b\n", encoding="utf-8")
    settings = Settings(_env_file=env_file)
    assert settings.llm_configured is True
    assert settings.adaption_model == "qwen3.5-397b"
    assert "dotenv-test-key-123" not in str(settings.public_summary())


def test_cors_origins_are_split_and_trimmed(monkeypatch):
    settings = _settings(monkeypatch, CORS_ORIGINS="http://a.test, http://b.test ")
    assert settings.cors_origin_list == ["http://a.test", "http://b.test"]


def test_default_database_path_is_absolute_and_inside_project():
    database = make_url(default_database_url()).database
    assert database is not None
    path = Path(database)
    assert path.is_absolute()
    assert path.parent == PROJECT_ROOT / "data"


def test_relative_database_url_resolves_against_project_root(monkeypatch):
    """A relative DATABASE_URL must not depend on the working directory."""
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./data/counterslot.db")
    get_settings.cache_clear()

    resolved = resolved_database_url()
    assert resolved.database is not None
    resolved_path = Path(resolved.database)
    assert resolved_path.is_absolute()
    assert resolved_path == (PROJECT_ROOT / "data" / "counterslot.db").resolve()


def test_in_memory_database_url_is_left_alone(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite://")
    get_settings.cache_clear()
    assert resolved_database_url().database is None


def test_vercel_runtime_uses_writable_temp_sqlite_path(monkeypatch):
    import tempfile

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    get_settings.cache_clear()
    db_path = Path(make_url(default_database_url()).database or "")
    assert db_path.parent == Path(tempfile.gettempdir()).resolve()

    monkeypatch.setenv("DATABASE_URL", "sqlite:///./data/counterslot.db")
    get_settings.cache_clear()
    resolved_path = Path(resolved_database_url().database or "")
    assert resolved_path == (Path(tempfile.gettempdir()) / "counterslot.db").resolve()
