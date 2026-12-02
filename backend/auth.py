"""JWT token creation/verification and password hashing utilities."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import bcrypt
from jose import JWTError, jwt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import get_settings
from backend.database import get_db

settings = get_settings()
bearer_scheme = HTTPBearer(auto_error=False)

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


# ---------------------------------------------------------------------------
# FastAPI dependencies
# ---------------------------------------------------------------------------

async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
):
    """Resolve the current user from a Bearer token. Returns the User ORM object."""
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    payload = decode_token(credentials.credentials)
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

    return user


async def require_admin(user=Depends(get_current_user)):
    """Dependency that enforces admin role."""
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user
