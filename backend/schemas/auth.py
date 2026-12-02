"""Auth request/response schemas."""
from __future__ import annotations

import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

_USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")
_MAX_EMAIL_LEN = 120


def _clean_email_input(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        if len(stripped) > _MAX_EMAIL_LEN:
            raise ValueError(f"Email must be at most {_MAX_EMAIL_LEN} characters")
        return stripped
    return value


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("username", mode="before")
    @classmethod
    def _normalise_login_username(cls, v: object) -> object:
        if isinstance(v, str):
            return v.strip().lower()
        return v


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128, description="8 to 128 characters")

    @field_validator("username", mode="before")
    @classmethod
    def _validate_and_normalise_username(cls, v: object) -> object:
        if not isinstance(v, str):
            return v
        cleaned = v.strip()
        if not _USERNAME_RE.fullmatch(cleaned):
            raise ValueError(
                "Username must be 3-50 characters containing only letters, digits, '_', '.', or '-'"
            )
        return cleaned.lower()

    @field_validator("email", mode="before")
    @classmethod
    def _precheck_email_length(cls, v: object) -> object:
        return _clean_email_input(v)

    @field_validator("email", mode="after")
    @classmethod
    def _normalise_email(cls, v: EmailStr) -> str:
        norm = str(v).strip().lower()
        if len(norm) > _MAX_EMAIL_LEN:
            raise ValueError(f"Email must be at most {_MAX_EMAIL_LEN} characters")
        return norm


class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    role: str

    model_config = ConfigDict(from_attributes=True)


class AuthResponse(BaseModel):
    user: UserResponse
    token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def _precheck_forgot_email(cls, v: object) -> object:
        return _clean_email_input(v)

    @field_validator("email", mode="after")
    @classmethod
    def _normalise_forgot_email(cls, v: EmailStr) -> str:
        norm = str(v).strip().lower()
        if len(norm) > _MAX_EMAIL_LEN:
            raise ValueError(f"Email must be at most {_MAX_EMAIL_LEN} characters")
        return norm


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=1, max_length=2048)
    new_password: str = Field(min_length=8, max_length=128, description="8 to 128 characters")
