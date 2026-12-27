from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import get_settings

_password_hasher = PasswordHasher()


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored Argon2 hash."""
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


_INSECURE_PLACEHOLDERS = frozenset(
    {
        "secret",
        "changeme",
        "jwt_secret_key",
        "dev-secret",
        "your-secret-key",
        "replace-me",
    }
)


def validate_jwt_settings() -> None:
    """Validate JWT configuration at startup; refuse missing or insecure secrets."""
    settings = get_settings()
    secret = settings.jwt_secret_key.strip()
    if not secret:
        raise RuntimeError(
            "JWT_SECRET_KEY is missing. Configure a strong secret before starting."
        )

    is_production = settings.app_env.strip().lower() in {"production", "prod"}
    is_weak = len(secret) < 32 or secret.lower() in _INSECURE_PLACEHOLDERS
    if is_production and is_weak:
        raise RuntimeError(
            "Insecure JWT_SECRET_KEY for production: must be at least 32 characters and not a placeholder."
        )


def _get_jwt_secret() -> str:
    secret = get_settings().jwt_secret_key.strip()
    if not secret:
        raise RuntimeError("JWT_SECRET_KEY is not configured.")
    return secret


def create_access_token(
    user_id: str,
    role: str,
    expires_delta: timedelta | None = None,
) -> tuple[str, int]:
    """Create a signed JWT access token with user ID and role claims."""
    settings = get_settings()
    secret = _get_jwt_secret()
    delta = expires_delta or timedelta(minutes=settings.access_token_expire_minutes)
    now = datetime.now(timezone.utc)
    expire = now + delta

    payload: dict[str, Any] = {
        "sub": user_id,
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    token = jwt.encode(payload, secret, algorithm=settings.jwt_algorithm)
    return token, max(1, int(delta.total_seconds()))


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a signed JWT access token."""
    settings = get_settings()
    secret = _get_jwt_secret()
    return jwt.decode(
        token,
        secret,
        algorithms=[settings.jwt_algorithm],
        options={"require": ["sub", "role", "exp"]},
    )
