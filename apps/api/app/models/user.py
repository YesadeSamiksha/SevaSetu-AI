from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.db.serialization import PyObjectId, utc_now


class UserRole(str, Enum):
    """Supported platform user roles."""

    CUSTOMER = "customer"
    EMPLOYEE = "employee"
    ADMIN = "admin"


class PublicRegistrationRole(str, Enum):
    """Roles permitted during public self-registration (admin excluded)."""

    CUSTOMER = "customer"
    EMPLOYEE = "employee"


class UserCreate(BaseModel):
    """Payload for creating a new user document."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password_hash: str = Field(..., min_length=1)
    role: PublicRegistrationRole = PublicRegistrationRole.CUSTOMER
    preferred_language: str = Field(default="en", min_length=2, max_length=16)
    is_active: bool = True
    skills: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=lambda: ["en"])
    is_available: bool = True
    max_capacity: int = Field(default=10, ge=1, le=100)


class UserUpdate(BaseModel):
    """Fields allowed when updating a user profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: str | None = Field(default=None, min_length=2, max_length=16)
    is_active: bool | None = None
    skills: list[str] | None = None
    languages: list[str] | None = None
    is_available: bool | None = None
    max_capacity: int | None = Field(default=None, ge=1, le=100)


class UserInDB(BaseModel):
    """Internal representation of a MongoDB `users` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    full_name: str
    email: EmailStr
    password_hash: str
    role: UserRole
    preferred_language: str = "en"
    is_active: bool = True
    skills: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=lambda: ["en"])
    is_available: bool = True
    max_capacity: int = 10
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)


class UserPublic(BaseModel):
    """Public-safe user schema (never exposes `password_hash`)."""

    id: PyObjectId
    full_name: str
    email: EmailStr
    role: UserRole
    preferred_language: str = "en"
    is_active: bool = True
    skills: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=lambda: ["en"])
    is_available: bool = True
    max_capacity: int = 10
    created_at: datetime
    updated_at: datetime
