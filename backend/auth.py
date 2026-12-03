"""JWT token creation/verification and password hashing utilities."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import secrets
from typing import Optional

from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import bcrypt
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import get_settings
from backend.database import get_db

settings = get_settings()
bearer_scheme = HTTPBearer(auto_error=False)

SESSION_COOKIE_NAME = "floodpred_session"
CSRF_COOKIE_NAME = "floodpred_csrf"
CSRF_HEADER_NAME = "X-CSRF-Token"
STATE_CHANGING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})

_last_ts_us: int = 0


def next_utc_now() -> datetime:
    """Return a strictly monotonic UTC datetime with sub-second precision.

    Steps by at least 10 microseconds on rapid back-to-back calls so tokens
    minted immediately before a password reset are strictly ``< password_changed_at``
    and tokens minted immediately after a reset are ``>= password_changed_at``.
    """
    global _last_ts_us
    now_us = int(round(datetime.now(timezone.utc).timestamp() * 1_000_000))
    if now_us <= _last_ts_us:
        now_us = _last_ts_us + 10
    _last_ts_us = now_us
    return datetime.fromtimestamp(now_us / 1_000_000, tz=timezone.utc)


def is_token_invalidated_by_password_change(
    payload: dict,
    password_changed_at: Optional[datetime],
) -> bool:
    """Return True if ``payload['iat']`` predates ``password_changed_at``."""
    if password_changed_at is None:
        return False
    iat = payload.get("iat")
    if not isinstance(iat, (int, float)):
        return True
    changed_dt = (
        password_changed_at
        if password_changed_at.tzinfo is not None
        else password_changed_at.replace(tzinfo=timezone.utc)
    )
    iat_us = int(round(float(iat) * 1_000_000))
    changed_us = int(round(changed_dt.timestamp() * 1_000_000))
    return iat_us < changed_us


# ---------------------------------------------------------------------------
# Password helpers
# ---------------------------------------------------------------------------

def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


# ---------------------------------------------------------------------------
# JWT helpers
# ---------------------------------------------------------------------------

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    cfg = get_settings()
    to_encode = data.copy()
    if "typ" not in to_encode:
        if to_encode.get("purpose") == "password_reset":
            to_encode["typ"] = "password_reset"
        else:
            to_encode["typ"] = "access"
    issued_at = next_utc_now()
    if "iat" not in to_encode:
        to_encode["iat"] = issued_at.timestamp()
    expire = issued_at + (
        expires_delta or timedelta(minutes=cfg.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, cfg.SECRET_KEY, algorithm=cfg.JWT_ALGORITHM)


def create_password_reset_token(
    username: str,
    expires_delta: Optional[timedelta] = None,
) -> str:
    return create_access_token(
        data={"sub": username, "typ": "password_reset", "purpose": "password_reset"},
        expires_delta=expires_delta or timedelta(minutes=15),
    )


def decode_token(token: str) -> dict:
    cfg = get_settings()
    try:
        return jwt.decode(token, cfg.SECRET_KEY, algorithms=[cfg.JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )


def set_auth_cookies(response: Response, access_token: str) -> None:
    """Set HttpOnly session cookie and readable CSRF cookie when AUTH_COOKIE_MODE is enabled."""
    cfg = get_settings()
    if not cfg.AUTH_COOKIE_MODE:
        return
    is_secure = (cfg.ENVIRONMENT or "development").strip().lower() != "development"
    max_age = cfg.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=is_secure,
        samesite="lax",
        path="/",
        max_age=max_age,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=is_secure,
        samesite="lax",
        path="/",
        max_age=max_age,
    )


def clear_auth_cookies(response: Response) -> None:
    """Clear both session and CSRF cookies across Bearer and Cookie auth modes."""
    cfg = get_settings()
    is_secure = (cfg.ENVIRONMENT or "development").strip().lower() != "development"
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=is_secure,
        httponly=True,
        samesite="lax",
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        secure=is_secure,
        httponly=False,
        samesite="lax",
    )


# ---------------------------------------------------------------------------
# FastAPI dependencies
# ---------------------------------------------------------------------------

async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
):
    """Resolve the current user from a Bearer token or (when enabled) session cookie."""
    cfg = get_settings()
    raw_token: Optional[str] = None
    auth_source: Optional[str] = None

    if credentials is not None and credentials.credentials:
        raw_token = credentials.credentials
        auth_source = "bearer"
    elif cfg.AUTH_COOKIE_MODE:
        cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
        if cookie_token:
            raw_token = cookie_token
            auth_source = "cookie"

    if raw_token is None or auth_source is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    request.state.auth_source = auth_source

    payload = decode_token(raw_token)
    token_typ = payload.get("typ")
    if token_typ is not None:
        if token_typ != "access":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type",
            )
    elif "purpose" in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    username: str | None = payload.get("sub")
    if username is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    # Import here to avoid circular imports (models -> database -> auth -> models)
    from backend.models.user import User

    result = await db.execute(select(User).where(User.username == username))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")

    if is_token_invalidated_by_password_change(payload, user.password_changed_at):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalidated by password change",
        )

    if auth_source == "cookie" and request.method.upper() in STATE_CHANGING_METHODS:
        csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
        csrf_header = request.headers.get(CSRF_HEADER_NAME)
        if (
            not csrf_cookie
            or not csrf_header
            or not secrets.compare_digest(csrf_cookie, csrf_header)
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="CSRF token missing or invalid",
            )

    return user


async def require_admin(user=Depends(get_current_user)):
    """Dependency that enforces admin role."""
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user
