"""Token helpers and the operator dependency.

No accounts, no OTPs, no passwords: operators present a local demo token from the
environment, citizens get an opaque anonymous session token. Nothing personal is stored.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets

from fastapi import Header, HTTPException, status

from app.core.config import get_settings

REDACTED = "***redacted***"
LOCAL_DEMO_OPERATOR_TOKEN = "local-demo-operator"


def constant_time_equals(left: str, right: str) -> bool:
    return hmac.compare_digest(left.encode("utf-8"), right.encode("utf-8"))


def mint_token(nbytes: int = 32) -> str:
    """Opaque anonymous session token."""
    return secrets.token_urlsafe(nbytes)


def hash_token(token: str) -> str:
    """Only the hash of a session token is ever stored."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def redact(value: str | None) -> str:
    """Placeholder used by the logger for any credential-shaped value."""
    return REDACTED


async def require_operator(x_operator_token: str | None = Header(default=None)) -> str:
    """Guard for /api/v1/operator/*.

    If ``OPERATOR_TOKEN`` is configured in the environment, it is strictly required.
    Only in ``app_env == "local"`` when ``OPERATOR_TOKEN`` is unset, an explicit local
    hackathon demo header (``local-demo-operator``) is accepted so the demo dashboard
    can run locally without modifying credentials.
    """
    settings = get_settings()
    expected = settings.operator_token
    if expected is None:
        if (
            settings.app_env == "local"
            and x_operator_token is not None
            and constant_time_equals(x_operator_token, LOCAL_DEMO_OPERATOR_TOKEN)
        ):
            return "operator_local_demo"
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "OPERATOR_AUTH_REQUIRED",
                "message": "Operator token required.",
            },
        )
    if x_operator_token is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "OPERATOR_AUTH_REQUIRED", "message": "Operator token required."},
        )
    if not constant_time_equals(x_operator_token, expected.get_secret_value()):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "OPERATOR_AUTH_INVALID", "message": "Operator token rejected."},
        )
    return "operator"
