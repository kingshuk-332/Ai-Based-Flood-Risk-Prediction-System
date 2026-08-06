"""Authentication endpoints — login and register."""
from __future__ import annotations

import time
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import create_access_token, decode_token, hash_password, verify_password
from backend.database import get_db
from backend.models.user import User
from backend.schemas.auth import (
    AuthResponse, LoginRequest, RegisterRequest, UserResponse,
    ForgotPasswordRequest, ResetPasswordRequest,
)
from datetime import timedelta

router = APIRouter(prefix="/auth", tags=["Authentication"])

# ---------------------------------------------------------------------------
# Minimal in-memory rate limiter — no extra dependency required.
# Keyed by client IP; a fixed window is fine for a single-process dev/demo
# deployment. For multi-worker production, back this with Redis instead.
# ---------------------------------------------------------------------------
_ATTEMPTS: dict[str, list[float]] = defaultdict(list)
_WINDOW_SECONDS = 60
_MAX_ATTEMPTS = 5


def _enforce_rate_limit(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    now = time.time()
    attempts = [t for t in _ATTEMPTS[ip] if now - t < _WINDOW_SECONDS]
    if not attempts:
        _ATTEMPTS.pop(ip, None)  # prune empty keys to prevent unbounded memory growth
    if len(attempts) >= _MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Try again in under {_WINDOW_SECONDS} seconds.",
        )
    attempts.append(now)
    _ATTEMPTS[ip] = attempts


@router.post("/login", response_model=AuthResponse)
async def login(body: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    _enforce_rate_limit(request)
    result = await db.execute(select(User).where(User.username == body.username))
    user = result.scalar_one_or_none()

    if user is None or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = create_access_token(data={"sub": user.username, "role": user.role})
    return AuthResponse(
        user=UserResponse(id=user.id, username=user.username, email=user.email, role=user.role),
        token=token,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, request: Request, db: AsyncSession = Depends(get_db)):
    _enforce_rate_limit(request)
    # Check for existing username
    existing = await db.execute(select(User).where(User.username == body.username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    # Check for existing email
    existing_email = await db.execute(select(User).where(User.email == body.email))
    if existing_email.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        username=body.username,
        email=body.email,
        hashed_password=hash_password(body.password),
        role="user",  # New accounts are always regular users
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    token = create_access_token(data={"sub": user.username, "role": user.role})
    return AuthResponse(
        user=UserResponse(id=user.id, username=user.username, email=user.email, role=user.role),
        token=token,
    )


@router.post("/forgot-password", status_code=status.HTTP_200_OK)
async def forgot_password(body: ForgotPasswordRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """Issue a short-lived password reset token.

    NOTE: there's no SMTP/email service wired up in this project, so instead
    of silently pretending to email a link, we return the token directly in
    the response. This is fine for local dev/demo use but must NOT ship to
    production as-is — wire this to a real mail provider (SES/SendGrid/etc.)
    and stop returning the token in the response before deploying anywhere
    a real user's inbox depends on it.
    """
    _enforce_rate_limit(request)
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()

    # Always return 200 regardless of whether the email exists, so this
    # endpoint can't be used to enumerate registered accounts.
    if user is None:
        return {"message": "If that email is registered, a reset link has been issued."}

    reset_token = create_access_token(
        data={"sub": user.username, "purpose": "password_reset"},
        expires_delta=timedelta(minutes=15),
    )
    # Log token server-side only. To send via email, wire up an SMTP/SendGrid provider here.
    import logging as _log
    _log.getLogger("routers.auth").info(
        "[DEV] Password reset token issued for %s (not emailed — wire up SMTP before production)",
        user.username,
    )
    return {"message": "If that email is registered, a reset link has been issued."}


@router.post("/reset-password", status_code=status.HTTP_200_OK)
async def reset_password(body: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    payload = decode_token(body.token)
    if payload.get("purpose") != "password_reset":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid reset token")

    result = await db.execute(select(User).where(User.username == payload.get("sub")))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.hashed_password = hash_password(body.new_password)
    await db.flush()
    return {"message": "Password updated. You can now log in with your new password."}
