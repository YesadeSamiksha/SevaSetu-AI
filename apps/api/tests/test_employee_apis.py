from datetime import timedelta

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.auth import get_user_repository
from app.api.dependencies.repositories import (
    get_audit_repository,
    get_internal_note_repository,
    get_message_repository,
    get_notification_repository,
    get_ticket_repository,
)
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.serialization import utc_now
from app.main import app
from app.models.audit_log import AuditLogCreate, AuditLogDocument
from app.models.internal_note import InternalNoteCreate, InternalNoteDocument
from app.models.message import MessageChannel, MessageDocument, SenderRole
from app.models.notification import NotificationCreate, NotificationDocument
from app.models.ticket import (
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.models.user import UserInDB, UserRole


class MockUserRepo:
    def __init__(self) -> None:
        self.users: dict[str, UserInDB] = {}

    def seed(self, full_name: str, email: str, role: UserRole) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        user = UserInDB(
            id=uid,
            full_name=full_name,
            email=email.lower(),
            password_hash=hash_password("Password123"),
            role=role,
            preferred_language="en",
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        self.users[uid] = user
        return user

    async def get_by_id(self, user_id: str) -> UserInDB | None:
        return self.users.get(user_id)


class MockTicketRepo:
    def __init__(self) -> None:
        self.tickets: dict[str, TicketDocument] = {}

    def seed(
        self,
        code: str,
        customer_id: str,
        employee_id: str,
        priority: TicketPriority = TicketPriority.MEDIUM,
        status: TicketStatus = TicketStatus.ASSIGNED,
        ai_summary: str | None = None,
    ) -> TicketDocument:
        now = utc_now()
        tid = str(ObjectId())
        doc = TicketDocument(
            id=tid,
            ticket_code=code,
            customer_id=customer_id,
            assigned_employee_id=employee_id,
            order_ref="ORD-9102",
            title=f"Issue {code}",
            description="Sample complaint description.",
            detected_language="hi",
            category="billing",
            priority=priority,
            status=status,
            sla_deadline=now + timedelta(hours=4),
            ai_summary=ai_summary,
            created_at=now - timedelta(minutes=15),
            updated_at=now,
        )
        self.tickets[tid] = doc
        return doc

    async def get_by_id(self, ticket_id: str) -> TicketDocument | None:
        return self.tickets.get(ticket_id)

    async def list_by_employee(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        matched = [
            t
            for t in reversed(list(self.tickets.values()))
            if t.assigned_employee_id == employee_id
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
        ]
        return matched[skip : skip + limit]

    async def count_by_employee(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
    ) -> int:
        return sum(
            1
            for t in self.tickets.values()
            if t.assigned_employee_id == employee_id
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
        )

    async def list_employee_queue(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        include_unassigned: bool = True,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        matched = [
            t
            for t in reversed(list(self.tickets.values()))
            if (
                t.assigned_employee_id == employee_id
                or (
                    include_unassigned
                    and t.assigned_employee_id is None
                    and t.status == TicketStatus.OPEN
                )
            )
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
        ]
        return matched[skip : skip + limit]

    async def count_employee_queue(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        include_unassigned: bool = True,
    ) -> int:
        return sum(
            1
            for t in self.tickets.values()
            if (
                t.assigned_employee_id == employee_id
                or (
                    include_unassigned
                    and t.assigned_employee_id is None
                    and t.status == TicketStatus.OPEN
                )
            )
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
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


class MockMessageRepo:
    def __init__(self) -> None:
        self.messages: list[MessageDocument] = []

    def seed(self, ticket_id: str, sender_id: str, text: str) -> None:
        self.messages.append(
            MessageDocument(
                id=str(ObjectId()),
                ticket_id=ticket_id,
                sender_role=SenderRole.CUSTOMER,
                sender_id=sender_id,
                original_text=text,
                language="hi",
                channel=MessageChannel.CHAT,
                created_at=utc_now(),
            )
        )

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[MessageDocument]:
        return [m for m in self.messages if m.ticket_id == ticket_id][:limit]


class MockInternalNoteRepo:
    def __init__(self) -> None:
        self.notes: list[InternalNoteDocument] = []

    async def create(
        self, payload: InternalNoteCreate
    ) -> InternalNoteDocument:
        doc = InternalNoteDocument(
            id=str(ObjectId()),
            ticket_id=payload.ticket_id,
            author_id=payload.author_id,
            author_name=payload.author_name,
            note_text=payload.note_text,
            created_at=utc_now(),
        )
        self.notes.insert(0, doc)
        return doc

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[InternalNoteDocument]:
        return [n for n in self.notes if n.ticket_id == ticket_id][:limit]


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

    async def list_by_actor(
        self, actor_id: str, limit: int = 50
    ) -> list[AuditLogDocument]:
        return [a for a in self.logs if a.actor_id == actor_id][:limit]


class MockNotificationRepo:
    def __init__(self) -> None:
        self.notifications: list[NotificationDocument] = []

    async def create(
        self, payload: NotificationCreate
    ) -> NotificationDocument:
        doc = NotificationDocument(
            id=str(ObjectId()),
            user_id=payload.user_id,
            message=payload.message,
            notification_type=payload.notification_type,
            is_read=payload.is_read,
            created_at=utc_now(),
        )
        self.notifications.insert(0, doc)
        return doc


@pytest.fixture
def employee_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key-for-unit-tests-32chars",
    )
    get_settings.cache_clear()

    user_repo = MockUserRepo()
    ticket_repo = MockTicketRepo()
    message_repo = MockMessageRepo()
    note_repo = MockInternalNoteRepo()
    audit_repo = MockAuditRepo()
    notification_repo = MockNotificationRepo()

    emp1 = user_repo.seed("Priya Sharma", "priya@example.com", UserRole.EMPLOYEE)
    emp2 = user_repo.seed("Arjun Deshmukh", "arjun@example.com", UserRole.EMPLOYEE)
    cust = user_repo.seed("Aarav Mehta", "aarav@example.com", UserRole.CUSTOMER)
    admin = user_repo.seed("Vikram Rao", "vikram@example.com", UserRole.ADMIN)

    t_emp1 = {"Authorization": f"Bearer {create_access_token(emp1.id, 'employee')[0]}"}
    t_emp2 = {"Authorization": f"Bearer {create_access_token(emp2.id, 'employee')[0]}"}
    t_cust = {"Authorization": f"Bearer {create_access_token(cust.id, 'customer')[0]}"}
    t_admin = {"Authorization": f"Bearer {create_access_token(admin.id, 'admin')[0]}"}

    ticket1 = ticket_repo.seed(
        "#SS-4821",
        cust.id,
        emp1.id,
        priority=TicketPriority.URGENT,
        status=TicketStatus.ASSIGNED,
        ai_summary="Existing summary from prior triage.",
    )
    ticket2 = ticket_repo.seed(
        "#SS-4822",
        cust.id,
        emp1.id,
        priority=TicketPriority.HIGH,
        status=TicketStatus.RESOLVED,
    )
    other_ticket = ticket_repo.seed(
        "#SS-4900",
        cust.id,
        emp2.id,
        priority=TicketPriority.MEDIUM,
        status=TicketStatus.IN_PROGRESS,
    )
    message_repo.seed(ticket1.id, cust.id, "Duplicate charge on order ORD-9102")

    notifications_list: list[object] = []

    async def _capture_notification(payload: object) -> None:
        notifications_list.append(payload)

    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[get_ticket_repository] = lambda: ticket_repo
    app.dependency_overrides[get_message_repository] = lambda: message_repo
    app.dependency_overrides[get_internal_note_repository] = lambda: note_repo
    app.dependency_overrides[get_audit_repository] = lambda: audit_repo
    app.dependency_overrides[get_notification_repository] = lambda: notification_repo

    with TestClient(app) as client:
        yield {
            "client": client,
            "t_emp1": t_emp1,
            "t_emp2": t_emp2,
            "t_cust": t_cust,
            "t_admin": t_admin,
            "ticket1": ticket1,
            "ticket2": ticket2,
            "other_ticket": other_ticket,
            "audit_repo": audit_repo,
            "notification_repo": notification_repo,
            "notifications": notification_repo.notifications,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_employee_profile_and_role_guards(employee_env) -> None:
    client = employee_env["client"]
    assert client.get("/api/v1/employee/profile").status_code == 401
    assert (
        client.get(
            "/api/v1/employee/profile", headers=employee_env["t_cust"]
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/employee/profile", headers=employee_env["t_admin"]
        ).status_code
        == 403
    )

    res = client.get("/api/v1/employee/profile", headers=employee_env["t_emp1"])
    assert res.status_code == 200
    assert res.json()["email"] == "priya@example.com"
    assert "password_hash" not in res.json()


def test_employee_tickets_filtering_and_assignment_guard(employee_env) -> None:
    client = employee_env["client"]
    t_emp1 = employee_env["t_emp1"]
    other_ticket = employee_env["other_ticket"]

    res = client.get(
        "/api/v1/employee/tickets?priority=urgent&skip=0&limit=10",
        headers=t_emp1,
    )
    assert res.status_code == 200
    assert res.json()["total"] == 1
    assert res.json()["items"][0]["ticket_code"] == "#SS-4821"

    # Active employees can read/peek at another employee's ticket for team visibility
    peek_res = client.get(
        f"/api/v1/employee/tickets/{other_ticket.id}", headers=t_emp1
    )
    assert peek_res.status_code == 200
    assert peek_res.json()["ticket_code"] == "#SS-4900"
    assert (
        client.get(
            f"/api/v1/employee/tickets/{ObjectId()}", headers=t_emp1
        ).status_code
        == 404
    )


def test_employee_status_transitions_and_audit(employee_env) -> None:
    client = employee_env["client"]
    t_emp1 = employee_env["t_emp1"]
    ticket1 = employee_env["ticket1"]
    audit_repo = employee_env["audit_repo"]

    # Invalid revert to open
    bad_open = client.patch(
        f"/api/v1/employee/tickets/{ticket1.id}/status",
        headers=t_emp1,
        json={"status": "open"},
    )
    assert bad_open.status_code == 400

    # Valid transition: assigned -> in_progress -> resolved -> closed
    res1 = client.patch(
        f"/api/v1/employee/tickets/{ticket1.id}/status",
        headers=t_emp1,
        json={"status": "in_progress"},
    )
    assert res1.status_code == 200
    assert res1.json()["status"] == "in_progress"

    res2 = client.patch(
        f"/api/v1/employee/tickets/{ticket1.id}/status",
        headers=t_emp1,
        json={"status": "closed"},
    )
    assert res2.status_code == 200
    assert res2.json()["status"] == "closed"

    # Closed is terminal
    bad_reopen = client.patch(
        f"/api/v1/employee/tickets/{ticket1.id}/status",
        headers=t_emp1,
        json={"status": "in_progress"},
    )
    assert bad_reopen.status_code == 400
    assert len(audit_repo.logs) == 3
    status_logs = [a for a in audit_repo.logs if a.action_type == "ticket_status_updated"]
    assert len(status_logs) == 2
    assert len(employee_env["notification_repo"].notifications) == 1


def test_internal_notes_privacy_and_isolation(employee_env) -> None:
    client = employee_env["client"]
    t_emp1 = employee_env["t_emp1"]
    t_emp2 = employee_env["t_emp2"]
    t_cust = employee_env["t_cust"]
    ticket1 = employee_env["ticket1"]

    note_res = client.post(
        f"/api/v1/employee/tickets/{ticket1.id}/notes",
        headers=t_emp1,
        json={"note_text": "Internal billing gateway log verified."},
    )
    assert note_res.status_code == 201
    assert note_res.json()["note_text"] == "Internal billing gateway log verified."

    # Customer cannot access internal notes endpoint
    assert (
        client.get(
            f"/api/v1/employee/tickets/{ticket1.id}/notes", headers=t_cust
        ).status_code
        == 403
    )
    # Teammate employees can read internal notes for handoff visibility
    peek_notes = client.get(
        f"/api/v1/employee/tickets/{ticket1.id}/notes", headers=t_emp2
    )
    assert peek_notes.status_code == 200
    assert len(peek_notes.json()) == 1
    # Teammate employees still cannot post internal notes onto another agent's ticket
    assert (
        client.post(
            f"/api/v1/employee/tickets/{ticket1.id}/notes",
            headers=t_emp2,
            json={"note_text": "Unauthorized write attempt."},
        ).status_code
        == 403
    )
    # Customer messages endpoint must NOT contain internal notes
    cust_msgs = client.get(
        f"/api/v1/customer/tickets/{ticket1.id}/messages", headers=t_cust
    ).json()
    assert len(cust_msgs) == 1
    assert cust_msgs[0]["original_text"] == "Duplicate charge on order ORD-9102"


def test_employee_summary_activity_and_ai_context(employee_env) -> None:
    client = employee_env["client"]
    t_emp1 = employee_env["t_emp1"]
    ticket1 = employee_env["ticket1"]

    summary = client.get(
        "/api/v1/employee/dashboard/summary", headers=t_emp1
    ).json()
    assert summary["total_assigned"] == 2
    assert summary["open_count"] == 1
    assert summary["resolved_count"] == 1
    assert summary["urgent_count"] == 1
    assert summary["avg_resolution_minutes"] is not None

    # Trigger an activity log
    client.post(
        f"/api/v1/employee/tickets/{ticket1.id}/notes",
        headers=t_emp1,
        json={"note_text": "Checking refund status."},
    )
    activity = client.get("/api/v1/employee/activity", headers=t_emp1).json()
    assert len(activity) == 1
    assert activity[0]["action_type"] == "internal_note_added"

    ctx = client.get(
        f"/api/v1/employee/tickets/{ticket1.id}/ai-context", headers=t_emp1
    ).json()
    assert ctx["ai_integrated"] is False
    assert ctx["existing_ai_summary"] == "Existing summary from prior triage."
    assert len(ctx["conversation_history"]) == 1


def test_employee_status_update_creates_customer_notification(
    employee_env,
) -> None:
    client = employee_env["client"]
    t_emp1 = employee_env["t_emp1"]
    ticket1 = employee_env["ticket1"]
    notifications = employee_env["notifications"]

    res = client.patch(
        f"/api/v1/employee/tickets/{ticket1.id}/status",
        headers=t_emp1,
        json={"status": "resolved"},
    )
    assert res.status_code == 200
    assert len(notifications) == 1
    assert notifications[0].user_id == ticket1.customer_id
    assert notifications[0].notification_type == "ticket_resolution"
    assert ticket1.ticket_code in notifications[0].message
