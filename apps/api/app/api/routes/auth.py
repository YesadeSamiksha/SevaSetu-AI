from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies.auth import (
    get_current_user,
    get_user_repository,
    to_public_user,
)
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import PublicRegistrationRole, UserCreate, UserPublic
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    LoginRequest,
    LogoutResponse,
    RegisterRequest,
    RegisterResponse,
    TokenResponse,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=RegisterResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register_user(
    payload: RegisterRequest,
    user_repo: UserRepository = Depends(get_user_repository),
) -> RegisterResponse:
    """Register a new customer or employee account."""
    existing = await user_repo.get_by_email(payload.email)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_create = UserCreate(
        full_name=payload.full_name.strip(),
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=PublicRegistrationRole.CUSTOMER,
        preferred_language=payload.preferred_language,
    )
    created = await user_repo.create(user_create)
    return RegisterResponse(
        message="Account created successfully.",
        user=to_public_user(created),
    )


@router.post("/login", response_model=TokenResponse)
async def login_user(
    payload: LoginRequest,
    user_repo: UserRepository = Depends(get_user_repository),
) -> TokenResponse:
    """Authenticate user credentials and return a signed JWT access token."""
    user = await user_repo.get_by_email(payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive.",
        )

    try:
        token, expires_in = create_access_token(
            user_id=user.id,
            role=user.role.value,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Authentication service is misconfigured.",
        ) from exc

    return TokenResponse(
        access_token=token,
        expires_in=expires_in,
        user=to_public_user(user),
    )


@router.get("/me", response_model=UserPublic)
async def read_current_user(
    current_user: UserPublic = Depends(get_current_user),
) -> UserPublic:
    """Return the currently authenticated user's profile."""
    return current_user


@router.post("/logout", response_model=LogoutResponse)
async def logout_user(
    current_user: UserPublic = Depends(get_current_user),
) -> LogoutResponse:
    """Acknowledge client-side logout (stateless JWT; does not revoke tokens server-side)."""
    return LogoutResponse(
        message=(
            f"Logout acknowledged for {current_user.email}. "
            "Stateless JWT is not revoked server-side; discard the token on the client."
        )
    )
