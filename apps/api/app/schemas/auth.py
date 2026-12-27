from pydantic import BaseModel, EmailStr, Field

from app.models.user import PublicRegistrationRole, UserPublic


class RegisterRequest(BaseModel):
    """Public registration payload (customer or employee only)."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: PublicRegistrationRole = PublicRegistrationRole.CUSTOMER
    preferred_language: str = Field(default="en", min_length=2, max_length=16)


class RegisterResponse(BaseModel):
    """Response returned after successful user registration."""

    message: str
    user: UserPublic


class LoginRequest(BaseModel):
    """Login credentials payload."""

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserPublic


class LogoutResponse(BaseModel):
    """Logout acknowledgement response."""

    message: str
