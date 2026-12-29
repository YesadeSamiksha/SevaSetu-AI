from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_access_token
from app.db.mongodb import db_manager
from app.models.user import UserInDB, UserPublic, UserRole
from app.repositories.user_repository import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def to_public_user(user: UserInDB) -> UserPublic:
    """Convert an internal UserInDB model to a public-safe UserPublic."""
    return UserPublic(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        preferred_language=user.preferred_language,
        spoken_language=user.spoken_language,
        phone=user.phone,
        is_active=user.is_active,
        department=user.department,
        skills=user.skills,
        qualifications=user.qualifications,
        experience_years=user.experience_years,
        languages=user.languages,
        language_proficiency=user.language_proficiency,
        is_available=user.is_available,
        max_capacity=user.max_capacity,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def get_user_repository() -> UserRepository:
    """Provide a UserRepository backed by the active MongoDB database."""
    try:
        database = db_manager.get_database()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc
    return UserRepository(database["users"])


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    user_repo: UserRepository = Depends(get_user_repository),
) -> UserPublic:
    """Validate Bearer JWT and return the authenticated active user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication service is misconfigured.",
        ) from exc
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = await user_repo.get_by_id(user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return to_public_user(user)


def require_roles(*allowed_roles: UserRole) -> Callable[..., UserPublic]:
    """Return a FastAPI dependency that enforces one of the allowed roles."""

    async def _role_checker(
        current_user: UserPublic = Depends(get_current_user),
    ) -> UserPublic:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return current_user

    return _role_checker


require_customer = require_roles(UserRole.CUSTOMER)
require_employee = require_roles(UserRole.EMPLOYEE)
require_admin = require_roles(UserRole.ADMIN)
