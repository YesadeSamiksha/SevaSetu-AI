from datetime import timedelta

import pytest
from bson import ObjectId
from fastapi import Depends
from fastapi.testclient import TestClient

from app.api.dependencies.auth import (
    get_user_repository,
    require_admin,
    require_customer,
    require_employee,
)
from app.core.config import get_settings
from app.core.security import create_access_token, decode_access_token, hash_password
from app.db.serialization import utc_now
from app.main import app
from app.models.user import UserCreate, UserInDB, UserPublic, UserRole


class InMemoryUserRepository:
    """Mocked UserRepository for isolated auth tests without Atlas writes."""

    def __init__(self) -> None:
        self._users: dict[str, UserInDB] = {}

    async def create(self, payload: UserCreate) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        user = UserInDB(
            id=uid,
            full_name=payload.full_name,
            email=payload.email.lower(),
            password_hash=payload.password_hash,
            role=UserRole(payload.role.value),
            preferred_language=payload.preferred_language,
            is_active=payload.is_active,
            created_at=now,
            updated_at=now,
        )
        self._users[uid] = user
        return user

    async def get_by_id(self, user_id: str) -> UserInDB | None:
        return self._users.get(user_id)

    async def get_by_email(self, email: str) -> UserInDB | None:
        lower = email.lower()
        for user in self._users.values():
            if user.email == lower:
                return user
        return None

    def seed_admin(self, email: str, password: str) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        admin = UserInDB(
            id=uid,
            full_name="Vikram Rao",
            email=email.lower(),
            password_hash=hash_password(password),
            role=UserRole.ADMIN,
            preferred_language="en",
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        self._users[uid] = admin
        return admin


@pytest.fixture
def auth_client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key-for-unit-tests-32chars",
    )
    get_settings.cache_clear()

    repo = InMemoryUserRepository()
    app.dependency_overrides[get_user_repository] = lambda: repo

    @app.get("/_test/customer-only")
    async def _customer_only(user: UserPublic = Depends(require_customer)):
        return {"role": user.role.value}

    @app.get("/_test/employee-only")
    async def _employee_only(user: UserPublic = Depends(require_employee)):
        return {"role": user.role.value}

    @app.get("/_test/admin-only")
    async def _admin_only(user: UserPublic = Depends(require_admin)):
        return {"role": user.role.value}

    with TestClient(app) as client:
        yield client, repo

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_register_customer_employee_and_block_admin(auth_client) -> None:
    client, repo = auth_client

    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Aarav Mehta",
            "email": "aarav@example.com",
            "password": "StrongPassword123",
            "role": "customer",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["email"] == "aarav@example.com"
    assert body["user"]["role"] == "customer"
    assert "password_hash" not in body["user"]

    stored = repo._users[body["user"]["id"]]
    assert stored.password_hash.startswith("$argon2id$")

    # Duplicate email returns 409
    dup = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Aarav Duplicate",
            "email": "aarav@example.com",
            "password": "StrongPassword123",
            "role": "customer",
        },
    )
    assert dup.status_code == 409

    # Public admin and employee registration are rejected with 422
    for forbidden_role in ("admin", "employee"):
        attempt = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": f"Fake {forbidden_role}",
                "email": f"fake_{forbidden_role}@example.com",
                "password": "StrongPassword123",
                "role": forbidden_role,
            },
        )
        assert attempt.status_code == 422


def test_login_me_logout_and_invalid_tokens(auth_client) -> None:
    client, repo = auth_client

    now = utc_now()
    emp_id = str(ObjectId())
    repo._users[emp_id] = UserInDB(
        id=emp_id,
        full_name="Priya Sharma",
        email="priya@example.com",
        password_hash=hash_password("EmployeePass123"),
        role=UserRole.EMPLOYEE,
        preferred_language="en",
        is_active=True,
        created_at=now,
        updated_at=now,
    )

    # Wrong password -> 401
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "priya@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Valid login -> 200 + JWT
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "priya@example.com", "password": "EmployeePass123"},
    )
    assert login_res.status_code == 200
    token_data = login_res.json()
    token = token_data["access_token"]
    assert token_data["token_type"] == "bearer"
    assert "password_hash" not in token_data["user"]

    claims = decode_access_token(token)
    assert claims["sub"] == token_data["user"]["id"]
    assert claims["role"] == "employee"

    # /me with valid token
    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "priya@example.com"

    # /me without token -> 401
    assert client.get("/api/v1/auth/me").status_code == 401

    # /me with invalid token -> 401
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": "Bearer invalid.jwt.token"},
        ).status_code
        == 401
    )

    # /me with expired token -> 401
    expired_token, _ = create_access_token(
        user_id=token_data["user"]["id"],
        role="employee",
        expires_delta=timedelta(seconds=-10),
    )
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        ).status_code
        == 401
    )

    # /logout with valid token -> 200
    logout_res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout_res.status_code == 200


def test_role_based_authorization(auth_client) -> None:
    client, repo = auth_client

    # Register customer
    cust_reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Customer User",
            "email": "cust@example.com",
            "password": "Password123",
            "role": "customer",
        },
    ).json()
    cust_token, _ = create_access_token(cust_reg["user"]["id"], "customer")

    # Seed admin directly in repo (never via public register)
    admin_user = repo.seed_admin("admin@example.com", "AdminPass123")
    admin_token, _ = create_access_token(admin_user.id, "admin")

    # Customer can access customer-only, forbidden on employee/admin
    assert (
        client.get(
            "/_test/customer-only",
            headers={"Authorization": f"Bearer {cust_token}"},
        ).status_code
        == 200
    )
    assert (
        client.get(
            "/_test/employee-only",
            headers={"Authorization": f"Bearer {cust_token}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/_test/admin-only",
            headers={"Authorization": f"Bearer {cust_token}"},
        ).status_code
        == 403
    )

    # Admin can access admin-only, forbidden on customer-only
    assert (
        client.get(
            "/_test/admin-only",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).status_code
        == 200
    )
    assert (
        client.get(
            "/_test/customer-only",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).status_code
        == 403
    )


def test_protected_endpoints_enforce_active_user_and_db_role(auth_client) -> None:
    client, repo = auth_client

    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Role Check User",
            "email": "rolecheck@example.com",
            "password": "Password123",
            "role": "customer",
        },
    ).json()
    user_id = reg["user"]["id"]
    token, _ = create_access_token(user_id, "customer")

    # Change role in DB from customer -> employee while keeping old token
    repo._users[user_id].role = UserRole.EMPLOYEE
    assert (
        client.get(
            "/_test/customer-only",
            headers={"Authorization": f"Bearer {token}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/_test/employee-only",
            headers={"Authorization": f"Bearer {token}"},
        ).status_code
        == 200
    )

    # Deactivate user in DB -> existing token must be rejected with 401
    repo._users[user_id].is_active = False
    assert (
        client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        ).status_code
        == 401
    )


def test_startup_refuses_missing_or_insecure_production_jwt_secret(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Missing secret -> refuses startup
    monkeypatch.setenv("JWT_SECRET_KEY", "")
    monkeypatch.setenv("APP_ENV", "development")
    get_settings.cache_clear()
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY is missing"):
        with TestClient(app):
            pass

    # Short/insecure secret in production -> refuses startup
    monkeypatch.setenv("JWT_SECRET_KEY", "secret")
    monkeypatch.setenv("APP_ENV", "production")
    get_settings.cache_clear()
    with pytest.raises(RuntimeError, match="Insecure JWT_SECRET_KEY for production"):
        with TestClient(app):
            pass

    get_settings.cache_clear()


def test_startup_rejects_wildcard_cors_and_missing_production_settings(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", "a-strong-production-secret-key-32-chars")
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("CORS_ORIGINS", "*")
    get_settings.cache_clear()
    with pytest.raises(RuntimeError, match="Wildcard '\\*' is not allowed"):
        with TestClient(app):
            pass

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CORS_ORIGINS", "https://demo.sevasetu.example")
    monkeypatch.setenv("MONGODB_URI", "")
    monkeypatch.setenv("SARVAM_API_KEY", "")
    get_settings.cache_clear()
    with pytest.raises(
        RuntimeError, match="Missing required production environment settings"
    ):
        with TestClient(app):
            pass

    get_settings.cache_clear()


def test_health_endpoints_do_not_leak_secrets(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-secret-key-for-unit-tests-32chars")
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:3000")
    monkeypatch.setenv("MONGODB_URI", "")
    get_settings.cache_clear()

    with TestClient(app) as client:
        health_res = client.get("/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "ok"

        db_res = client.get("/health/db")
        assert db_res.status_code == 503
        body = db_res.json()
        assert body["connected"] is False
        assert "mongodb+srv" not in body["detail"].lower()

    get_settings.cache_clear()
