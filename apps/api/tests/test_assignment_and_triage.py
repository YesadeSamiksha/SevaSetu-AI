import asyncio
import json

import httpx2
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.ai import get_chat_service, get_translation_service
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
from app.models.message import MessageCreate, MessageDocument
from app.models.notification import NotificationCreate, NotificationDocument
from app.models.ticket import (
    TicketCreate,
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.models.user import UserInDB, UserPublic, UserRole
from app.services.ai.chat import ChatService
from app.services.ai.client import SarvamClient
from app.services.ai.translation import TranslationService
from app.services.ai.triage import classify_complaint
from app.services.assignment import AssignmentEngine, score_employee


class _RepoUsers:
    def __init__(self, users: list[UserInDB]) -> None:
        self.items = {u.id: u for u in users}

    async def get_by_id(self, uid: str) -> UserInDB | None:
        return self.items.get(uid)

    async def list_by_role(self, role: UserRole, limit: int = 50) -> list[UserPublic]:
        return [
            UserPublic.model_validate(u.model_dump(exclude={"password_hash"}))
            for u in self.items.values()
            if u.role == role
        ][:limit]


class _RepoTickets:
    def __init__(self) -> None:
        self.items: dict[str, TicketDocument] = {}

    async def create(self, payload: TicketCreate) -> TicketDocument:
        now = utc_now()
        tid = str(ObjectId())
        doc = TicketDocument(
            id=tid,
            ticket_code=payload.ticket_code,
            customer_id=payload.customer_id,
            assigned_employee_id=payload.assigned_employee_id,
            order_ref=payload.order_ref,
            title=payload.title,
            description=payload.description,
            detected_language=payload.detected_language,
            category=payload.category,
            priority=payload.priority,
            status=payload.status,
            sla_deadline=payload.sla_deadline,
            ai_summary=payload.ai_summary,
            confidence_score=payload.confidence_score,
            required_skills=payload.required_skills,
            assignment_status=payload.assignment_status,
            assignment_reason=payload.assignment_reason,
            assignment_history=payload.assignment_history,
            created_at=now,
            updated_at=now,
        )
        self.items[tid] = doc
        return doc

    async def get_by_id(self, tid: str) -> TicketDocument | None:
        return self.items.get(tid)

    async def list_by_customer(
        self, customer_id: str, status=None, skip: int = 0, limit: int = 20
    ) -> list[TicketDocument]:
        rows = [
            t
            for t in self.items.values()
            if t.customer_id == customer_id and (status is None or t.status == status)
        ]
        return rows[skip : skip + limit]

    async def count_by_customer(self, customer_id: str, status=None) -> int:
        return len(await self.list_by_customer(customer_id, status=status, limit=500))

    async def list_by_employee(
        self, employee_id: str, status=None, priority=None, skip: int = 0, limit: int = 20
    ) -> list[TicketDocument]:
        rows = [
            t
            for t in self.items.values()
            if t.assigned_employee_id == employee_id
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
        ]
        return rows[skip : skip + limit]

    async def count_by_employee(
        self, employee_id: str, status=None, priority=None
    ) -> int:
        return len(
            await self.list_by_employee(
                employee_id, status=status, priority=priority, limit=500
            )
        )

    async def count_all(self, assigned_employee_id: str | None = None, status=None) -> int:
        return sum(
            1
            for t in self.items.values()
            if (assigned_employee_id is None or t.assigned_employee_id == assigned_employee_id)
            and (status is None or t.status == status)
        )

    async def update(self, tid: str, payload: TicketUpdate) -> TicketDocument | None:
        t = self.items.get(tid)
        if t is None:
            return None
        updated = t.model_copy(
            update={**payload.model_dump(exclude_none=True), "updated_at": utc_now()}
        )
        self.items[tid] = updated
        return updated


class _RepoMessages:
    def __init__(self) -> None:
        self.items: list[MessageDocument] = []

    async def create(self, payload: MessageCreate) -> MessageDocument:
        doc = MessageDocument(
            id=str(ObjectId()),
            ticket_id=payload.ticket_id,
            sender_role=payload.sender_role,
            sender_id=payload.sender_id,
            original_text=payload.original_text,
            translated_text=payload.translated_text,
            language=payload.language,
            channel=payload.channel,
            created_at=utc_now(),
        )
        self.items.append(doc)
        return doc

    async def list_by_ticket(self, tid: str, limit: int = 100) -> list[MessageDocument]:
        return [m for m in self.items if m.ticket_id == tid][:limit]


class _RepoNotifications:
    def __init__(self) -> None:
        self.items: list[NotificationDocument] = []

    async def create(self, payload: NotificationCreate) -> NotificationDocument:
        doc = NotificationDocument(
            id=str(ObjectId()),
            user_id=payload.user_id,
            message=payload.message,
            notification_type=payload.notification_type,
            is_read=payload.is_read,
            created_at=utc_now(),
        )
        self.items.append(doc)
        return doc

    async def list_by_user(
        self, user_id: str, unread_only: bool = False, limit: int = 50
    ) -> list[NotificationDocument]:
        return [
            n
            for n in self.items
            if n.user_id == user_id and (not unread_only or not n.is_read)
        ][:limit]


class _RepoAudits:
    def __init__(self) -> None:
        self.items: list[AuditLogDocument] = []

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
        self.items.append(doc)
        return doc


class _RepoNotes:
    async def list_by_ticket(self, _tid: str) -> list:
        return []


def _make_user(
    *,
    name: str,
    email: str,
    role: UserRole,
    skills: list[str] | None = None,
    languages: list[str] | None = None,
    is_active: bool = True,
    is_available: bool = True,
    max_capacity: int = 10,
) -> UserInDB:
    now = utc_now()
    return UserInDB(
        id=str(ObjectId()),
        full_name=name,
        email=email,
        password_hash=hash_password("Pass1234"),
        role=role,
        preferred_language=(languages or ["en"])[0],
        is_active=is_active,
        skills=skills or [],
        languages=languages or ["en"],
        is_available=is_available,
        max_capacity=max_capacity,
        created_at=now,
        updated_at=now,
    )


@pytest.mark.asyncio
async def test_triage_valid_and_fallback_on_invalid_output() -> None:
    ok_client = SarvamClient(
        api_key="sk_test",
        transport=httpx2.MockTransport(
            lambda _: httpx2.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "category": "billing",
                                        "priority": "urgent",
                                        "required_skills": ["billing", "refund"],
                                        "summary": "Customer charged twice.",
                                        "confidence_score": 0.92,
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        ),
    )
    res_ok = await classify_complaint(
        title="Double charge",
        description="I was billed twice.",
        chat_service=ChatService(client=ok_client),
    )
    assert res_ok.category == "billing"
    assert res_ok.priority == TicketPriority.URGENT
    assert res_ok.confidence_score == 0.92
    assert res_ok.classification_source == "sarvam"

    bad_client = SarvamClient(
        api_key="sk_test",
        transport=httpx2.MockTransport(
            lambda _: httpx2.Response(
                200, json={"choices": [{"message": {"content": "not json"}}]}
            )
        ),
    )
    res_fb = await classify_complaint(
        title="Urgent refund needed",
        description="Please refund my order immediately.",
        chat_service=ChatService(client=bad_client),
    )
    assert res_fb.category == "refund"
    assert res_fb.priority == TicketPriority.HIGH
    assert res_fb.confidence_score == 0.0
    assert res_fb.classification_source == "fallback"


@pytest.mark.asyncio
async def test_concurrent_assignment_respects_capacity_and_notification_failure() -> None:
    now = utc_now()
    emp = _make_user(
        name="Capacity One",
        email="cap@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["en"],
        max_capacity=2,
    )
    users = _RepoUsers([emp])
    tickets = _RepoTickets()

    class _FailingNotifications(_RepoNotifications):
        async def create(self, payload: NotificationCreate) -> NotificationDocument:
            raise RuntimeError("Simulated notification failure")

    engine = AssignmentEngine(users, tickets, _FailingNotifications())
    created = [
        await tickets.create(
            TicketCreate(
                ticket_code=f"SS-90{i}",
                customer_id=str(ObjectId()),
                title=f"Concurrent {i}",
                description="Test",
                category="billing",
                sla_deadline=now,
            )
        )
        for i in range(3)
    ]

    results = await asyncio.gather(*(engine.auto_assign(t) for t in created))
    assigned_count = sum(1 for r in results if r.assigned_employee_id == emp.id)
    unassigned_count = sum(1 for r in results if r.assignment_status == "unassigned")
    assert assigned_count == 2
    assert unassigned_count == 1


@pytest.mark.asyncio
async def test_assignment_engine_scoring_capacity_and_no_eligible() -> None:
    now = utc_now()
    inactive = _make_user(
        name="Inactive",
        email="inact@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["mr"],
        is_active=False,
    )
    full_cap = _make_user(
        name="Full",
        email="full@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["mr"],
        max_capacity=1,
    )
    best = _make_user(
        name="Best Match",
        email="best@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["mr", "en"],
        max_capacity=5,
    )
    users = _RepoUsers([inactive, full_cap, best])
    tickets = _RepoTickets()
    notifs = _RepoNotifications()

    # Seed 1 active ticket on full_cap so it reaches max_capacity=1
    await tickets.create(
        TicketCreate(
            ticket_code="SS-0001",
            customer_id=str(ObjectId()),
            assigned_employee_id=full_cap.id,
            title="Existing",
            description="Existing",
            status=TicketStatus.ASSIGNED,
            sla_deadline=now,
        )
    )

    new_ticket = await tickets.create(
        TicketCreate(
            ticket_code="SS-0002",
            customer_id=str(ObjectId()),
            title="Billing issue",
            description="Charged twice",
            category="billing",
            detected_language="mr",
            required_skills=["billing"],
            priority=TicketPriority.URGENT,
            sla_deadline=now,
        )
    )

    assert (
        score_employee(
            employee=UserPublic.model_validate(inactive.model_dump(exclude={"password_hash"})),
            active_count=0,
            ticket=new_ticket,
        )
        is None
    )

    engine = AssignmentEngine(users, tickets, notifs)
    assigned = await engine.auto_assign(new_ticket)
    assert assigned.assigned_employee_id == best.id
    assert assigned.status == TicketStatus.ASSIGNED
    assert assigned.assignment_status == "assigned"

    # Calling auto_assign again must not reassign or duplicate notifications
    before_notifs = len(notifs.items)
    again = await engine.auto_assign(assigned)
    assert again.assigned_employee_id == best.id
    assert len(notifs.items) == before_notifs

    # When no eligible employees exist, ticket stays unassigned honestly
    empty_engine = AssignmentEngine(_RepoUsers([]), tickets, notifs)
    unassigned_ticket = await tickets.create(
        TicketCreate(
            ticket_code="SS-0003",
            customer_id=str(ObjectId()),
            title="No staff",
            description="Test",
            sla_deadline=now,
        )
    )
    res_unassigned = await empty_engine.auto_assign(unassigned_ticket)
    assert res_unassigned.assigned_employee_id is None
    assert res_unassigned.assignment_status == "unassigned"
    assert res_unassigned.status == TicketStatus.OPEN


def test_cross_dashboard_customer_to_employee_to_customer_flow(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-secret-key-for-unit-tests-32chars")
    get_settings.cache_clear()

    cust = _make_user(
        name="Aarav Mehta",
        email="aarav@example.com",
        role=UserRole.CUSTOMER,
        languages=["mr"],
    )
    emp = _make_user(
        name="Priya Sharma",
        email="priya@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["mr", "en"],
    )
    users = _RepoUsers([cust, emp])
    tickets = _RepoTickets()
    messages = _RepoMessages()
    notifs = _RepoNotifications()
    audits = _RepoAudits()

    sarvam_client = SarvamClient(
        api_key="sk_test",
        transport=httpx2.MockTransport(
            lambda req: httpx2.Response(
                200,
                json=(
                    {"translated_text": "तुमचा रिफंड मंजूर झाला आहे."}
                    if "/translate" in str(req.url)
                    else {
                        "choices": [
                            {
                                "message": {
                                    "content": json.dumps(
                                        {
                                            "category": "billing",
                                            "priority": "high",
                                            "required_skills": ["billing"],
                                            "summary": "Duplicate billing charge.",
                                            "confidence_score": 0.9,
                                        }
                                    )
                                }
                            }
                        ]
                    }
                ),
            )
        ),
    )

    app.dependency_overrides[get_user_repository] = lambda: users
    app.dependency_overrides[get_ticket_repository] = lambda: tickets
    app.dependency_overrides[get_message_repository] = lambda: messages
    app.dependency_overrides[get_notification_repository] = lambda: notifs
    app.dependency_overrides[get_audit_repository] = lambda: audits
    app.dependency_overrides[get_internal_note_repository] = lambda: _RepoNotes()
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=sarvam_client)
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(
        client=sarvam_client
    )

    t_cust = {"Authorization": f"Bearer {create_access_token(cust.id, 'customer')[0]}"}
    t_emp = {"Authorization": f"Bearer {create_access_token(emp.id, 'employee')[0]}"}

    with TestClient(app) as client:
        # 1. Customer creates complaint -> classified & auto-assigned to Priya
        c_res = client.post(
            "/api/v1/customer/tickets",
            headers=t_cust,
            json={
                "title": "Duplicate invoice charge",
                "description": "Charged twice for order ORD-9102.",
                "category": "billing",
                "detected_language": "mr",
            },
        )
        assert c_res.status_code == 201
        created_ticket = c_res.json()
        assert created_ticket["assigned_employee_id"] == emp.id
        assert created_ticket["status"] == "assigned"

        # 2. Employee sees ticket & notification
        emp_tickets = client.get("/api/v1/employee/tickets", headers=t_emp).json()
        assert emp_tickets["total"] == 1
        emp_notifs = client.get("/api/v1/employee/notifications", headers=t_emp).json()
        assert len(emp_notifs) == 1

        # 3. Employee sends customer-visible reply (translated to Marathi)
        rep_res = client.post(
            f"/api/v1/employee/tickets/{created_ticket['id']}/messages",
            headers=t_emp,
            json={"message_text": "Your refund is approved."},
        )
        assert rep_res.status_code == 201
        assert rep_res.json()["sender_role"] == "employee"
        assert rep_res.json()["translated_text"] == "तुमचा रिफंड मंजूर झाला आहे."

        # 4. Employee resolves ticket
        st_res = client.patch(
            f"/api/v1/employee/tickets/{created_ticket['id']}/status",
            headers=t_emp,
            json={"status": "resolved"},
        )
        assert st_res.status_code == 200
        assert st_res.json()["status"] == "resolved"

        # 5. Customer sees reply, resolved status, and notifications
        cust_msgs = client.get(
            f"/api/v1/customer/tickets/{created_ticket['id']}/messages",
            headers=t_cust,
        ).json()
        assert len(cust_msgs) == 1
        assert cust_msgs[0]["sender_role"] == "employee"

        cust_notifs = client.get("/api/v1/customer/notifications", headers=t_cust).json()
        assert len(cust_notifs) >= 3  # ticket_created, ticket_assigned, ticket_reply, ticket_updated

    app.dependency_overrides.clear()
    get_settings.cache_clear()
