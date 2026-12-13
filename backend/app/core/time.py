"""Single source of truth for time. Freshness is a product feature, so no ad-hoc clocks."""

from __future__ import annotations

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.core.config import get_settings


def now_utc() -> datetime:
    return datetime.now(tz=timezone.utc)


def local_zone() -> ZoneInfo:
    return ZoneInfo(get_settings().timezone)


def now_local() -> datetime:
    return now_utc().astimezone(local_zone())


def ensure_local(value: datetime) -> datetime:
    """Attach configured local timezone if SQLite returned a naive datetime."""
    if value.tzinfo is None:
        return value.replace(tzinfo=local_zone())
    return value.astimezone(local_zone())


def age_minutes(updated_at: datetime, *, reference: datetime | None = None) -> int:
    ref = ensure_local(reference) if reference is not None else now_local()
    ts = ensure_local(updated_at)
    delta = ref - ts
    return max(0, int(delta.total_seconds() // 60))


def iso(value: datetime) -> str:
    return ensure_local(value).isoformat(timespec="seconds")
