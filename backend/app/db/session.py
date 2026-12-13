"""SQLAlchemy 2 engine/session factory and schema initialization.

The SQLite path is resolved to an absolute file so the database is the same regardless
of the directory uvicorn or pytest was started from.
"""

from __future__ import annotations

from collections.abc import Iterator
import os
from pathlib import Path
import tempfile

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import PROJECT_ROOT, get_settings

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def resolved_database_url() -> URL:
    """Resolve a relative SQLite path against project root locally, or temp dir on Vercel."""
    url = make_url(get_settings().database_url)
    if url.get_backend_name() != "sqlite":
        return url

    database = url.database
    if not database or database == ":memory:" or Path(database).is_absolute():
        return url

    if os.getenv("VERCEL"):
        target = (Path(tempfile.gettempdir()) / Path(database).name).resolve()
        return url.set(database=str(target))

    target = (PROJECT_ROOT / database).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    return url.set(database=str(target))


def get_engine() -> Engine:
    global _engine, _session_factory
    if _engine is None:
        url = resolved_database_url()
        if url.get_backend_name() == "sqlite":
            if url.database and url.database != ":memory:":
                Path(url.database).parent.mkdir(parents=True, exist_ok=True)
            _engine = create_engine(
                url,
                future=True,
                connect_args={"check_same_thread": False},
            )

            @event.listens_for(_engine, "connect")
            def _set_sqlite_pragma(dbapi_connection, _connection_record):
                cursor = dbapi_connection.cursor()
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.close()
        else:
            _engine = create_engine(url, future=True)
        _session_factory = sessionmaker(
            bind=_engine,
            autoflush=False,
            expire_on_commit=False,
        )
    return _engine


def reset_engine() -> None:
    """Dispose the cached engine (used by tests when switching temporary SQLite files)."""
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _session_factory = None


def init_db() -> None:
    """Create tables if missing and seed SIMULATED hackathon data idempotently."""
    from app.db.models import Base
    from app.db.seed import seed_if_empty

    engine = get_engine()
    Base.metadata.create_all(bind=engine)
    assert _session_factory is not None
    with _session_factory() as session:
        seed_if_empty(session)


def get_session() -> Iterator[Session]:
    get_engine()
    assert _session_factory is not None
    session = _session_factory()
    try:
        yield session
    finally:
        session.close()
