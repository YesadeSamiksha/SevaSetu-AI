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
from app.services.assignment import AssignmentEngine, is_employee_eligible, score_employee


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

    async def list_employee_queue(
        self,
        employee_id: str,
        status=None,
        priority=None,
        include_unassigned: bool = True,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        rows = [
            t
            for t in self.items.values()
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
        return rows[skip : skip + limit]

    async def count_employee_queue(
        self,
        employee_id: str,
        status=None,
        priority=None,
        include_unassigned: bool = True,
    ) -> int:
        return len(
            await self.list_employee_queue(
                employee_id,
                status=status,
                priority=priority,
                include_unassigned=include_unassigned,
                limit=500,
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


def test_customer_ui_translation_and_dual_language_chat(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-secret-key-for-unit-tests-32chars")
    get_settings.cache_clear()

    cust = _make_user(
        name="Aarav",
        email="aarav2@example.com",
        role=UserRole.CUSTOMER,
        languages=["en"],
    )
    users = _RepoUsers([cust])
    tickets = _RepoTickets()
    messages = _RepoMessages()
    notifs = _RepoNotifications()

    sarvam_client = SarvamClient(
        api_key="sk_test",
        transport=httpx2.MockTransport(
            lambda req: httpx2.Response(
                200,
                json=(
                    {"translated_text": "मराठी मजकूर"}
                    if "/translate" in str(req.url)
                    else {
                        "choices": [
                            {
                                "message": {
                                    "content": "Your request is received."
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
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=sarvam_client)
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(
        client=sarvam_client
    )

    t_cust = {"Authorization": f"Bearer {create_access_token(cust.id, 'customer')[0]}"}

    with TestClient(app) as client:
        langs = client.get("/api/v1/customer/languages").json()
        assert len(langs) == 11
        assert any(l["code"] == "od" and l["bcp47"] == "od-IN" for l in langs)

        ui_res = client.post(
            "/api/v1/customer/translate-ui",
            headers=t_cust,
            json={
                "target_language": "mr",
                "strings": {"title": "Customer Portal"},
            },
        )
        assert ui_res.status_code == 200
        assert ui_res.json()["translations"]["title"] == "मराठी मजकूर"
        assert ui_res.json()["partial_failure"] is False

        # Dual chat preferences (Hindi spoken -> Marathi response)
        chat_res = client.post(
            "/api/v1/customer/ai-chat",
            headers=t_cust,
            json={
                "message": "मेरा ऑर्डर कहाँ है?",
                "spoken_language": "hi",
                "preferred_language": "mr",
            },
        )
        assert chat_res.status_code == 200
        assert chat_res.json()["reply_text"] == "मराठी मजकूर"
        # Saved profile preferred_language remains unchanged ("en")
        assert users.items[cust.id].preferred_language == "en"

    app.dependency_overrides.clear()
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_department_qualification_and_proficiency_assignment() -> None:
    now = utc_now()
    low_load_wrong_dept = _make_user(
        name="General Low Load",
        email="gen@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["en"],
    ).model_copy(update={"qualifications": ["accounting"]})
    specialist = _make_user(
        name="Billing Specialist",
        email="spec@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["mr", "en"],
    )
    specialist = specialist.model_copy(
        update={
            "department": "billing",
            "qualifications": ["accounting"],
            "language_proficiency": {"mr": "native"},
        }
    )

    ticket = TicketDocument(
        id=str(ObjectId()),
        ticket_code="SS-7777",
        customer_id=str(ObjectId()),
        title="Tax invoice issue",
        description="GST mismatch",
        detected_language="mr",
        category="billing",
        department="billing",
        priority=TicketPriority.HIGH,
        status=TicketStatus.OPEN,
        sla_deadline=now,
        required_skills=["billing"],
        required_qualifications=["accounting"],
    )

    s_gen = score_employee(
        employee=UserPublic.model_validate(
            low_load_wrong_dept.model_dump(exclude={"password_hash"})
        ),
        active_count=0,
        ticket=ticket,
    )
    s_spec = score_employee(
        employee=UserPublic.model_validate(
            specialist.model_dump(exclude={"password_hash"})
        ),
        active_count=2,
        ticket=ticket,
    )
    assert s_gen is not None and s_spec is not None
    assert s_spec > s_gen


@pytest.mark.asyncio
async def test_mandatory_qualification_and_skill_eligibility() -> None:
    now = utc_now()
    unqualified = _make_user(
        name="Unqualified Emp",
        email="unqual@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["en"],
    )
    no_skill = _make_user(
        name="No Skill Emp",
        email="noskill@example.com",
        role=UserRole.EMPLOYEE,
        skills=["delivery"],
        languages=["en"],
    ).model_copy(update={"qualifications": ["ccna"]})

    ticket = TicketDocument(
        id=str(ObjectId()),
        ticket_code="SS-8888",
        customer_id=str(ObjectId()),
        title="Network outage",
        description="VPN down",
        detected_language="en",
        category="technical",
        department="technical",
        priority=TicketPriority.HIGH,
        status=TicketStatus.OPEN,
        sla_deadline=now,
        required_skills=["networking"],
        required_qualifications=["ccna"],
    )

    ok1, reason1 = is_employee_eligible(
        employee=UserPublic.model_validate(
            unqualified.model_dump(exclude={"password_hash"})
        ),
        active_count=0,
        ticket=ticket,
    )
    ok2, reason2 = is_employee_eligible(
        employee=UserPublic.model_validate(
            no_skill.model_dump(exclude={"password_hash"})
        ),
        active_count=0,
        ticket=ticket,
    )
    assert not ok1 and reason1 == "missing_mandatory_qualification"
    assert not ok2 and reason2 == "missing_required_skill"

    tickets = _RepoTickets()
    created = await tickets.create(
        TicketCreate(
            ticket_code="SS-8889",
            customer_id=str(ObjectId()),
            title="Network outage",
            description="VPN down",
            category="technical",
            department="technical",
            required_skills=["networking"],
            required_qualifications=["ccna"],
            sla_deadline=now,
        )
    )
    engine = AssignmentEngine(_RepoUsers([unqualified, no_skill]), tickets, _RepoNotifications())
    res = await engine.auto_assign(created)
    assert res.assigned_employee_id is None
    assert res.assignment_status == "unassigned"


def test_multilingual_chat_matrix_and_employee_profile_persistence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-secret-key-for-unit-tests-32chars")
    get_settings.cache_clear()

    cust = _make_user(
        name="Aarav",
        email="aarav3@example.com",
        role=UserRole.CUSTOMER,
        languages=["en"],
    )
    emp = _make_user(
        name="Priya",
        email="priya3@example.com",
        role=UserRole.EMPLOYEE,
        skills=["billing"],
        languages=["en"],
    )

    class _UpdatableUsers(_RepoUsers):
        async def update(self, user_id: str, payload) -> UserInDB | None:
            u = self.items.get(user_id)
            if u is None:
                return None
            updated = u.model_copy(
                update={**payload.model_dump(exclude_none=True), "updated_at": utc_now()}
            )
            self.items[user_id] = updated
            return updated

    users = _UpdatableUsers([cust, emp])
    tickets = _RepoTickets()
    messages = _RepoMessages()
    notifs = _RepoNotifications()

    def _mock_sarvam(req: httpx2.Request) -> httpx2.Response:
        body = json.loads(req.content.decode("utf-8"))
        if "/translate" in str(req.url):
            tgt = body.get("target_language_code")
            if tgt == "mr-IN":
                return httpx2.Response(200, json={"translated_text": "मराठी उत्तर"})
            if tgt == "hi-IN":
                return httpx2.Response(200, json={"translated_text": "हिंदी उत्तर"})
            return httpx2.Response(200, json={"translated_text": "English reply"})
        return httpx2.Response(
            200,
            json={"choices": [{"message": {"content": "English reply"}}]},
        )

    sarvam_client = SarvamClient(
        api_key="sk_test",
        transport=httpx2.MockTransport(_mock_sarvam),
    )
    app.dependency_overrides[get_user_repository] = lambda: users
    app.dependency_overrides[get_ticket_repository] = lambda: tickets
    app.dependency_overrides[get_message_repository] = lambda: messages
    app.dependency_overrides[get_notification_repository] = lambda: notifs
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=sarvam_client)
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(
        client=sarvam_client
    )

    t_cust = {"Authorization": f"Bearer {create_access_token(cust.id, 'customer')[0]}"}
    t_emp = {"Authorization": f"Bearer {create_access_token(emp.id, 'employee')[0]}"}

    with TestClient(app) as client:
        # Hindi -> Marathi
        r1 = client.post(
            "/api/v1/customer/ai-chat",
            headers=t_cust,
            json={"message": "मेरा बिल गलत है", "spoken_language": "hi", "preferred_language": "mr"},
        )
        assert r1.status_code == 200
        assert r1.json()["reply_text"] == "मराठी उत्तर"

        # Marathi -> English
        r2 = client.post(
            "/api/v1/customer/ai-chat",
            headers=t_cust,
            json={
                "message": "माझा रिफंड कुठे आहे?",
                "ticket_id": r1.json()["ticket_id"],
                "spoken_language": "mr",
                "preferred_language": "en",
            },
        )
        assert r2.status_code == 200
        assert r2.json()["reply_text"] == "English reply"

        # English -> Hindi
        r3 = client.post(
            "/api/v1/customer/ai-chat",
            headers=t_cust,
            json={
                "message": "Please escalate this.",
                "ticket_id": r1.json()["ticket_id"],
                "spoken_language": "en",
                "preferred_language": "hi",
            },
        )
        assert r3.status_code == 200
        assert r3.json()["reply_text"] == "हिंदी उत्तर"
        assert users.items[cust.id].preferred_language == "en"

        # Employee profile update persists skills/qualifications/proficiency and cannot change role
        ep = client.patch(
            "/api/v1/employee/profile",
            headers=t_emp,
            json={
                "department": "billing",
                "skills": ["billing", "refund"],
                "qualifications": ["accounting"],
                "languages": ["mr", "hi", "en"],
                "language_proficiency": {"mr": "native", "hi": "fluent"},
                "is_available": True,
                "max_capacity": 8,
                "role": "admin",
            },
        )
        assert ep.status_code == 200
        body = ep.json()
        assert body["role"] == "employee"
        assert body["department"] == "billing"
        assert body["qualifications"] == ["accounting"]
        assert body["language_proficiency"] == {"mr": "native", "hi": "fluent"}
        assert body["max_capacity"] == 8

    app.dependency_overrides.clear()
    get_settings.cache_clear()
