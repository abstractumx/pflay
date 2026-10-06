"""Who is calling.

Sign in with Apple is the only sign-in (ADR 0002). Until the Apple Developer setup exists,
dev builds identify the user with an `X-Dev-User` header; outside ENV=dev it is refused.
Swapping in SIWA token verification changes this module only.
"""

import hmac

from fastapi import Header, HTTPException

from app.core.config import get_settings


def current_user(x_dev_user: str | None = Header(default=None)) -> str:
    if get_settings().env != "dev":
        raise HTTPException(501, "Sign in with Apple is not configured yet")
    if not x_dev_user:
        raise HTTPException(401, "Missing X-Dev-User header (dev sign-in)")
    return x_dev_user


def require_admin(x_admin_token: str | None = Header(default=None)) -> None:
    if not x_admin_token or not hmac.compare_digest(x_admin_token, get_settings().admin_token):
        raise HTTPException(403, "Admin token required")
