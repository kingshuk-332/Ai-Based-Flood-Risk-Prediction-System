"""Authentication endpoints — login, register, profile, and password reset."""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.auth import (
    clear_auth_cookies,
    create_access_token,
    create_password_reset_token,
    decode_token,
    get_current_user,
    hash_password,
    is_token_invalidated_by_password_change,
    next_utc_now,
    set_auth_cookies,
    verify_password,
)
from backend.database import get_db
from backend.models.user import User
from backend.rate_limit import enforce_rate_limit
from backend.schemas.auth import (
    AuthResponse,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserResponse,
)
from backend.services.email import send_password_reset_email


router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """Return the authenticated user's profile."""
    return UserResponse(
        id=current_user.id,
        username=current_user.username,
        email=current_user.email,
        role=current_user.role,
    )


@router.post("/login", response_model=AuthResponse)
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    norm_username = body.username.strip().lower()
    enforce_rate_limit(request, "login", username=norm_username)

    result = await db.execute(select(User).where(func.lower(User.username) == norm_username))
    user = result.scalar_one_or_none()

    if user is None or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = create_access_token(data={"sub": user.username, "role": user.role, "typ": "access"})
    set_auth_cookies(response, token)
    return AuthResponse(
        user=UserResponse(id=user.id, username=user.username, email=user.email, role=user.role),
        token=token,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    enforce_rate_limit(request, "register")
    norm_username = body.username.strip().lower()
    norm_email = str(body.email).strip().lower()

    # Case-insensitive uniqueness check for username
    existing = await db.execute(select(User).where(func.lower(User.username) == norm_username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    # Case-insensitive uniqueness check for email
    existing_email = await db.execute(select(User).where(func.lower(User.email) == norm_email))
    if existing_email.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        username=norm_username,
        email=norm_email,
        hashed_password=hash_password(body.password),
        role="user",  # New accounts are always regular users
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)

    token = create_access_token(data={"sub": user.username, "role": user.role, "typ": "access"})
    set_auth_cookies(response, token)
    return AuthResponse(
        user=UserResponse(id=user.id, username=user.username, email=user.email, role=user.role),
        token=token,
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
async def logout(response: Response):
    """Clear session and CSRF cookies across both authentication modes."""
    clear_auth_cookies(response)
    return {"message": "Logged out"}


@router.post("/forgot-password", status_code=status.HTTP_200_OK)
async def forgot_password(
    body: ForgotPasswordRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Issue a short-lived password reset token and dispatch a transactional email."""
    enforce_rate_limit(request, "forgot_password")
    norm_email = str(body.email).strip().lower()
    result = await db.execute(select(User).where(func.lower(User.email) == norm_email))
    user = result.scalar_one_or_none()

    # Always return 200 regardless of whether the email exists, so this
    # endpoint can't be used to enumerate registered accounts.
    if user is None:
        return {"message": "If that email is registered, a reset link has been issued."}

    reset_token = create_password_reset_token(
        username=user.username,
        expires_delta=timedelta(minutes=15),
    )

    background_tasks.add_task(send_password_reset_email, user.email, user.username, reset_token)
    return {"message": "If that email is registered, a reset link has been issued."}


@router.post("/reset-password", status_code=status.HTTP_200_OK)
async def reset_password(
    body: ResetPasswordRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    enforce_rate_limit(request, "reset_password")
    payload = decode_token(body.token)
    if payload.get("typ") != "password_reset":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid reset token")

    result = await db.execute(select(User).where(User.username == payload.get("sub")))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if is_token_invalidated_by_password_change(payload, user.password_changed_at):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token has already been used or invalidated",
        )

    user.hashed_password = hash_password(body.new_password)
    user.password_changed_at = next_utc_now()
    await db.flush()
    return {"message": "Password updated. You can now log in with your new password."}
