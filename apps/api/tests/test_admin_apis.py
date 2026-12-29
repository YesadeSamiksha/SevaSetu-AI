from datetime import datetime, timedelta
from typing import Any, Literal

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.auth import get_user_repository
from app.api.dependencies.repositories import (
    get_audit_repository,
    get_internal_note_repository,
    get_message_repository,
    get_notification_repository,
    get_sla_policy_repository,
    get_ticket_repository,
)
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.serialization import utc_now
from app.main import app
from app.models.audit_log import AuditLogCreate, AuditLogDocument
from app.models.internal_note import InternalNoteDocument
from app.models.message import MessageChannel, MessageDocument, SenderRole
from app.models.sla_policy import (
    SlaPolicyCreate,
    SlaPolicyDocument,
    SlaPolicyUpdate,
)
from app.models.ticket import (
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.models.user import UserInDB, UserPublic, UserRole, UserUpdate


class MockUserRepo:
    def __init__(self) -> None:
        self.users: dict[str, UserInDB] = {}

    def seed(
        self,
        full_name: str,
        email: str,
        role: UserRole,
        is_active: bool = True,
    ) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        user = UserInDB(
            id=uid,
            full_name=full_name,
            email=email.lower(),
            password_hash=hash_password("Password123"),
            role=role,
            preferred_language="en",
            is_active=is_active,
            created_at=now,
            updated_at=now,
        )
        self.users[uid] = user
        return user

    async def get_by_id(self, user_id: str) -> UserInDB | None:
        return self.users.get(user_id)

    async def update(self, user_id: str, payload: UserUpdate) -> UserInDB | None:
        user = self.users.get(user_id)
        if user is None:
            return None
        updates = payload.model_dump(exclude_none=True)
        updated = user.model_copy(update={**updates, "updated_at": utc_now()})
        self.users[user_id] = updated
        return updated

    def _filter(
        self,
        role: UserRole | None = None,
        search: str | None = None,
        is_active: bool | None = None,
    ) -> list[UserInDB]:
        res = list(self.users.values())
        if role is not None:
            res = [u for u in res if u.role == role]
        if is_active is not None:
            res = [u for u in res if u.is_active == is_active]
        if search and search.strip():
            q = search.strip().lower()
            res = [
                u
                for u in res
                if q in u.full_name.lower() or q in u.email.lower()
            ]
        return res

    async def search_users(
        self,
        role: UserRole | None = None,
        search: str | None = None,
        is_active: bool | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[UserPublic]:
        matched = self._filter(role=role, search=search, is_active=is_active)
        return [
            UserPublic.model_validate(u.model_dump(exclude={"password_hash"}))
            for u in matched[skip : skip + limit]
        ]

    async def count_users(
        self,
        role: UserRole | None = None,
        search: str | None = None,
        is_active: bool | None = None,
    ) -> int:
        return len(self._filter(role=role, search=search, is_active=is_active))


class MockTicketRepo:
    def __init__(self) -> None:
        self.tickets: dict[str, TicketDocument] = {}

    def seed(
        self,
        code: str,
        customer_id: str,
        assigned_employee_id: str | None,
        category: str,
        priority: TicketPriority,
        status: TicketStatus,
        ai_summary: str | None = None,
    ) -> TicketDocument:
        now = utc_now()
        tid = str(ObjectId())
        doc = TicketDocument(
            id=tid,
            ticket_code=code,
            customer_id=customer_id,
            assigned_employee_id=assigned_employee_id,
            order_ref="ORD-9102",
            title=f"Issue {code}",
            description="Sample complaint description.",
            detected_language="en",
            category=category,
            priority=priority,
            status=status,
            sla_deadline=now + timedelta(hours=4),
            ai_summary=ai_summary,
            created_at=now - timedelta(minutes=20),
            updated_at=now,
        )
        self.tickets[tid] = doc
        return doc

    async def get_by_id(self, ticket_id: str) -> TicketDocument | None:
        return self.tickets.get(ticket_id)

    def _filter(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> list[TicketDocument]:
        res = list(reversed(list(self.tickets.values())))
        if status is not None:
            res = [t for t in res if t.status == status]
        if priority is not None:
            res = [t for t in res if t.priority == priority]
        if category:
            res = [t for t in res if t.category == category]
        if assigned_employee_id:
            res = [
                t
                for t in res
                if t.assigned_employee_id == assigned_employee_id
            ]
        if customer_id:
            res = [t for t in res if t.customer_id == customer_id]
        if ticket_code:
            q = ticket_code.lower()
            res = [t for t in res if q in t.ticket_code.lower()]
        return res

    async def list_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        matched = self._filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
        return matched[skip : skip + limit]

    async def count_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> int:
        return len(
            self._filter(
                status=status,
                priority=priority,
                category=category,
                assigned_employee_id=assigned_employee_id,
                customer_id=customer_id,
                ticket_code=ticket_code,
            )
        )

    async def update(
        self, ticket_id: str, payload: TicketUpdate
    ) -> TicketDocument | None:
        ticket = self.tickets.get(ticket_id)
        if ticket is None:
            return None
        updates = payload.model_dump(exclude_none=True)
        updated = ticket.model_copy(update={**updates, "updated_at": utc_now()})
        self.tickets[ticket_id] = updated
        return updated

    async def unassign(self, ticket_id: str) -> TicketDocument | None:
        ticket = self.tickets.get(ticket_id)
        if ticket is None:
            return None
        updated = ticket.model_copy(
            update={
                "assigned_employee_id": None,
                "status": TicketStatus.OPEN,
                "updated_at": utc_now(),
            }
        )
        self.tickets[ticket_id] = updated
        return updated

    async def get_trends_aggregation(
        self,
        granularity: Literal["daily", "weekly"],
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        buckets: dict[str, int] = {}
        fmt = "%Y-%m-%d" if granularity == "daily" else "%Y-W%V"
        for t in self.tickets.values():
            if start_date and t.created_at < start_date:
                continue
            if end_date and t.created_at > end_date:
                continue
            key = t.created_at.strftime(fmt)
            buckets[key] = buckets.get(key, 0) + 1
        return [{"period": k, "count": buckets[k]} for k in sorted(buckets)]

    async def get_category_aggregation(self) -> list[dict[str, Any]]:
        counts: dict[str, int] = {}
        for t in self.tickets.values():
            cat = t.category or "uncategorized"
            counts[cat] = counts.get(cat, 0) + 1
        return [
            {"category": k, "count": v}
            for k, v in sorted(counts.items(), key=lambda x: -x[1])
        ]


class MockMessageRepo:
    def __init__(self) -> None:
        self.messages: list[MessageDocument] = []

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[MessageDocument]:
        return [m for m in self.messages if m.ticket_id == ticket_id][:limit]


class MockNoteRepo:
    def __init__(self) -> None:
        self.notes: list[InternalNoteDocument] = []

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[InternalNoteDocument]:
        return [n for n in self.notes if n.ticket_id == ticket_id][:limit]


class MockSlaRepo:
    def __init__(self) -> None:
        self.policies: dict[str, SlaPolicyDocument] = {}

    async def create(self, payload: SlaPolicyCreate) -> SlaPolicyDocument:
        now = utc_now()
        pid = str(ObjectId())
        doc = SlaPolicyDocument(
            id=pid,
            priority=payload.priority,
            first_response_minutes=payload.first_response_minutes,
            resolution_minutes=payload.resolution_minutes,
            is_active=payload.is_active,
            created_at=now,
            updated_at=now,
        )
        self.policies[pid] = doc
        return doc

    async def get_by_id(self, policy_id: str) -> SlaPolicyDocument | None:
        return self.policies.get(policy_id)

    async def get_active_by_priority(
        self, priority: TicketPriority
    ) -> SlaPolicyDocument | None:
        for p in self.policies.values():
            if p.priority == priority and p.is_active:
                return p
        return None

    async def list_all(self, limit: int = 50) -> list[SlaPolicyDocument]:
        return list(self.policies.values())[:limit]

    async def update(
        self, policy_id: str, payload: SlaPolicyUpdate
    ) -> SlaPolicyDocument | None:
        existing = self.policies.get(policy_id)
        if existing is None:
            return None
        updates = payload.model_dump(exclude_none=True)
        updated = existing.model_copy(
            update={**updates, "updated_at": utc_now()}
        )
        self.policies[policy_id] = updated
        return updated


class MockAuditRepo:
    def __init__(self) -> None:
        self.logs: list[AuditLogDocument] = []

    async def create(self, payload: AuditLogCreate) -> AuditLogDocument:
        doc = AuditLogDocument(
            id=str(ObjectId()),
            actor_id=payload.actor_id,
            actor_name=payload.actor_name,
            action_type=payload.action_type,
            ticket_code=payload.ticket_code,
            details=payload.details,
            created_at=utc_now(),
        )
        self.logs.insert(0, doc)
        return doc

    def _filter(
        self,
        actor_id: str | None = None,
        action_type: str | None = None,
        ticket_code: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[AuditLogDocument]:
        res = list(self.logs)
        if actor_id:
            res = [a for a in res if a.actor_id == actor_id]
        if action_type:
            res = [a for a in res if a.action_type == action_type]
        if ticket_code:
            res = [a for a in res if a.ticket_code == ticket_code]
        if start_date:
            res = [a for a in res if a.created_at >= start_date]
        if end_date:
            res = [a for a in res if a.created_at <= end_date]
        return res

    async def list_logs(
        self,
        actor_id: str | None = None,
        action_type: str | None = None,
        ticket_code: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[AuditLogDocument]:
        return self._filter(
            actor_id=actor_id,
            action_type=action_type,
            ticket_code=ticket_code,
            start_date=start_date,
            end_date=end_date,
        )[skip : skip + limit]

    async def count_logs(
        self,
        actor_id: str | None = None,
        action_type: str | None = None,
        ticket_code: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> int:
        return len(
            self._filter(
                actor_id=actor_id,
                action_type=action_type,
                ticket_code=ticket_code,
                start_date=start_date,
                end_date=end_date,
            )
        )


async def _noop_async(_payload: object) -> None:
    return None


@pytest.fixture
def admin_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key-for-unit-tests-32chars",
    )
    get_settings.cache_clear()

    user_repo = MockUserRepo()
    ticket_repo = MockTicketRepo()
    message_repo = MockMessageRepo()
    note_repo = MockNoteRepo()
    sla_repo = MockSlaRepo()
    audit_repo = MockAuditRepo()

    admin = user_repo.seed("Vikram Rao", "vikram@example.com", UserRole.ADMIN)
    emp1 = user_repo.seed("Priya Sharma", "priya@example.com", UserRole.EMPLOYEE)
    emp2 = user_repo.seed(
        "Arjun Deshmukh", "arjun@example.com", UserRole.EMPLOYEE, is_active=False
    )
    cust = user_repo.seed("Aarav Mehta", "aarav@example.com", UserRole.CUSTOMER)

    t_admin = {"Authorization": f"Bearer {create_access_token(admin.id, 'admin')[0]}"}
    t_emp = {"Authorization": f"Bearer {create_access_token(emp1.id, 'employee')[0]}"}
    t_cust = {"Authorization": f"Bearer {create_access_token(cust.id, 'customer')[0]}"}

    tk1 = ticket_repo.seed(
        "#SS-4821",
        cust.id,
        emp1.id,
        "billing",
        TicketPriority.URGENT,
        TicketStatus.IN_PROGRESS,
    )
    tk2 = ticket_repo.seed(
        "#SS-4822",
        cust.id,
        emp1.id,
        "billing",
        TicketPriority.HIGH,
        TicketStatus.RESOLVED,
        ai_summary="Auto-resolved duplicate charge.",
    )
    tk3 = ticket_repo.seed(
        "#SS-4823",
        cust.id,
        None,
        "",
        TicketPriority.MEDIUM,
        TicketStatus.OPEN,
    )

    message_repo.messages.append(
        MessageDocument(
            id=str(ObjectId()),
            ticket_id=tk1.id,
            sender_role=SenderRole.CUSTOMER,
            sender_id=cust.id,
            original_text="Duplicate charge",
            language="en",
            channel=MessageChannel.CHAT,
            created_at=utc_now(),
        )
    )
    note_repo.notes.append(
        InternalNoteDocument(
            id=str(ObjectId()),
            ticket_id=tk1.id,
            author_id=emp1.id,
            author_name=emp1.full_name,
            note_text="Gateway confirmed.",
            created_at=utc_now(),
        )
    )

    notifications_list: list[object] = []

    async def _capture_notification(payload: object) -> None:
        notifications_list.append(payload)

    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[get_ticket_repository] = lambda: ticket_repo
    app.dependency_overrides[get_message_repository] = lambda: message_repo
    app.dependency_overrides[get_internal_note_repository] = lambda: note_repo
    app.dependency_overrides[get_sla_policy_repository] = lambda: sla_repo
    app.dependency_overrides[get_audit_repository] = lambda: audit_repo
    app.dependency_overrides[get_notification_repository] = lambda: type(
        "_Notifications",
        (),
        {"create": staticmethod(_capture_notification)},
    )()

    with TestClient(app) as client:
        yield {
            "client": client,
            "admin": admin,
            "emp1": emp1,
            "emp2": emp2,
            "cust": cust,
            "t_admin": t_admin,
            "t_emp": t_emp,
            "t_cust": t_cust,
            "tk1": tk1,
            "tk3": tk3,
            "audit_repo": audit_repo,
            "notifications": notifications_list,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_admin_only_authorization(admin_env) -> None:
    client = admin_env["client"]
    assert client.get("/api/v1/admin/dashboard/overview").status_code == 401
    assert (
        client.get(
            "/api/v1/admin/dashboard/overview", headers=admin_env["t_cust"]
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/admin/dashboard/overview", headers=admin_env["t_emp"]
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/admin/ai-context", headers=admin_env["t_emp"]
        ).status_code
        == 403
    )


def test_admin_overview_trends_and_categories(admin_env) -> None:
    client = admin_env["client"]
    t_admin = admin_env["t_admin"]

    overview = client.get(
        "/api/v1/admin/dashboard/overview", headers=t_admin
    ).json()
    assert overview["total_complaints"] == 3
    assert overview["open_tickets"] == 1
    assert overview["in_progress_tickets"] == 1
    assert overview["resolved_tickets"] == 1
    assert overview["urgent_tickets"] == 1
    assert overview["ai_resolution_rate"] == 100.0
    assert overview["sla_compliance_rate"] == 100.0

    trends = client.get(
        "/api/v1/admin/analytics/trends?granularity=daily", headers=t_admin
    ).json()
    assert trends["granularity"] == "daily"
    assert trends["items"][0]["count"] == 3

    cats = client.get(
        "/api/v1/admin/analytics/categories", headers=t_admin
    ).json()
    assert cats["total"] == 3
    cat_names = {c["category"] for c in cats["items"]}
    assert "billing" in cat_names
    assert "uncategorized" in cat_names


def test_admin_employee_management_and_restrictions(admin_env) -> None:
    client = admin_env["client"]
    t_admin = admin_env["t_admin"]
    admin = admin_env["admin"]
    emp1 = admin_env["emp1"]
    cust = admin_env["cust"]

    res = client.get(
        "/api/v1/admin/employees?search=Priya&is_active=true", headers=t_admin
    ).json()
    assert res["total"] == 1
    assert res["items"][0]["assigned_count"] == 2
    assert res["items"][0]["in_progress_count"] == 1
    assert res["items"][0]["resolved_count"] == 1

    # Self-deactivation blocked
    assert (
        client.patch(
            f"/api/v1/admin/employees/{admin.id}/status",
            headers=t_admin,
            json={"is_active": False},
        ).status_code
        == 400
    )

    # Non-employee target blocked
    assert (
        client.patch(
            f"/api/v1/admin/employees/{cust.id}/status",
            headers=t_admin,
            json={"is_active": False},
        ).status_code
        == 400
    )

    # Valid deactivation
    deact = client.patch(
        f"/api/v1/admin/employees/{emp1.id}/status",
        headers=t_admin,
        json={"is_active": False},
    )
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False


def test_admin_tickets_search_detail_and_assignment(admin_env) -> None:
    client = admin_env["client"]
    t_admin = admin_env["t_admin"]
    emp1 = admin_env["emp1"]
    emp2 = admin_env["emp2"]
    cust = admin_env["cust"]
    tk1 = admin_env["tk1"]
    tk3 = admin_env["tk3"]

    search = client.get(
        "/api/v1/admin/tickets?ticket_code=4821", headers=t_admin
    ).json()
    assert search["total"] == 1
    assert search["items"][0]["id"] == tk1.id

    detail = client.get(
        f"/api/v1/admin/tickets/{tk1.id}", headers=t_admin
    ).json()
    assert len(detail["messages"]) == 1
    assert len(detail["internal_notes"]) == 1

    # Inactive employee assignment blocked
    assert (
        client.patch(
            f"/api/v1/admin/tickets/{tk3.id}/assign",
            headers=t_admin,
            json={"assigned_employee_id": emp2.id},
        ).status_code
        == 400
    )

    # Customer assignment blocked
    assert (
        client.patch(
            f"/api/v1/admin/tickets/{tk3.id}/assign",
            headers=t_admin,
            json={"assigned_employee_id": cust.id},
        ).status_code
        == 400
    )

    # Valid assignment
    assigned = client.patch(
        f"/api/v1/admin/tickets/{tk3.id}/assign",
        headers=t_admin,
        json={"assigned_employee_id": emp1.id},
    )
    assert assigned.status_code == 200
    assert assigned.json()["assigned_employee_id"] == emp1.id
    assert assigned.json()["status"] == "assigned"

    # Explicit unassignment
    unassigned = client.patch(
        f"/api/v1/admin/tickets/{tk3.id}/assign",
        headers=t_admin,
        json={"assigned_employee_id": None},
    )
    assert unassigned.status_code == 200
    assert unassigned.json()["assigned_employee_id"] is None
    assert unassigned.json()["status"] == "open"


def test_admin_sla_policies_audit_logs_and_ai_context(admin_env) -> None:
    client = admin_env["client"]
    t_admin = admin_env["t_admin"]

    # Negative duration rejected
    assert (
        client.post(
            "/api/v1/admin/sla/policies",
            headers=t_admin,
            json={
                "priority": "urgent",
                "first_response_minutes": -5,
                "resolution_minutes": 60,
            },
        ).status_code
        == 422
    )

    created = client.post(
        "/api/v1/admin/sla/policies",
        headers=t_admin,
        json={
            "priority": "urgent",
            "first_response_minutes": 15,
            "resolution_minutes": 120,
            "is_active": True,
        },
    )
    assert created.status_code == 201
    policy_id = created.json()["id"]

    # Duplicate active policy for same priority rejected
    assert (
        client.post(
            "/api/v1/admin/sla/policies",
            headers=t_admin,
            json={
                "priority": "urgent",
                "first_response_minutes": 10,
                "resolution_minutes": 90,
                "is_active": True,
            },
        ).status_code
        == 409
    )

    updated = client.patch(
        f"/api/v1/admin/sla/policies/{policy_id}",
        headers=t_admin,
        json={"resolution_minutes": 90},
    )
    assert updated.status_code == 200
    assert updated.json()["resolution_minutes"] == 90

    logs = client.get(
        "/api/v1/admin/audit-logs?action_type=sla_policy_created",
        headers=t_admin,
    ).json()
    assert logs["total"] == 1

    ai_ctx = client.get(
        "/api/v1/admin/ai-context", headers=t_admin
    ).json()
    assert ai_ctx["ai_integrated"] is False
    assert ai_ctx["overview"]["total_complaints"] == 3
    assert len(ai_ctx["active_sla_policies"]) == 1


def test_admin_ticket_assignment_creates_customer_notification_once(
    admin_env,
) -> None:
    client = admin_env["client"]
    t_admin = admin_env["t_admin"]
    emp1 = admin_env["emp1"]
    cust = admin_env["cust"]
    tk3 = admin_env["tk3"]
    notifications = admin_env["notifications"]

    # First assignment to emp1 -> 1 notification for customer
    res1 = client.patch(
        f"/api/v1/admin/tickets/{tk3.id}/assign",
        headers=t_admin,
        json={"assigned_employee_id": emp1.id},
    )
    assert res1.status_code == 200
    assert len(notifications) == 1
    assert notifications[0].user_id == cust.id
    assert notifications[0].notification_type == "ticket_assigned"
    assert tk3.ticket_code in notifications[0].message

    # Re-submitting same employee -> must NOT create a duplicate notification
    res2 = client.patch(
        f"/api/v1/admin/tickets/{tk3.id}/assign",
        headers=t_admin,
        json={"assigned_employee_id": emp1.id},
    )
    assert res2.status_code == 200
    assert len(notifications) == 1
