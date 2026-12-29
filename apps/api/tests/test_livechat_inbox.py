from datetime import datetime, timedelta
from types import SimpleNamespace
from typing import Any

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.ai import (
    get_chat_service,
    get_sarvam_control_service,
    get_translation_service,
)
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
from app.models.message import MessageChannel, MessageCreate, MessageDocument, SenderRole
from app.models.notification import NotificationCreate, NotificationDocument
from app.models.ticket import (
    TicketCreate,
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.models.user import UserCreate, UserInDB, UserPublic, UserRole, UserUpdate
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.services.ai.exceptions import SarvamServiceError


class _FakeInsertResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class _FakeCollection:
    """Minimal Mongo-like async collection storing real datetime values for BSON fidelity."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []

    async def insert_one(self, doc: dict[str, Any]) -> _FakeInsertResult:
        oid = ObjectId()
        stored = dict(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return _FakeInsertResult(oid)

    @staticmethod
    def _matches(doc: dict[str, Any], query: dict[str, Any]) -> bool:
        for key, cond in query.items():
            if key == "$or":
                if not any(_FakeCollection._matches(doc, sub) for sub in cond):
                    return False
                continue
            if key == "$and":
                if not all(_FakeCollection._matches(doc, sub) for sub in cond):
                    return False
                continue
            val = doc.get(key)
            if isinstance(cond, dict):
                if "$in" in cond and val not in cond["$in"]:
                    return False
                if "$nin" in cond and val in cond["$nin"]:
                    return False
                if "$regex" in cond:
                    import re

                    pat = cond["$regex"]
                    flags = re.IGNORECASE if "i" in cond.get("$options", "") else 0
                    if isinstance(val, list):
                        if not any(re.search(pat, str(item), flags) for item in val):
                            return False
                    elif not val or not re.search(pat, str(val), flags):
                        return False
            elif val != cond:
                return False
        return True

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        for doc in self.docs:
            if self._matches(doc, query):
                return dict(doc)
        return None

    async def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        return_document: Any = None,
    ) -> dict[str, Any] | None:
        for doc in self.docs:
            if self._matches(doc, query):
                for k, v in update.get("$set", {}).items():
                    doc[k] = v
                return dict(doc)
        return None

    async def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for doc in self.docs if self._matches(doc, query))


class _InboxUserRepo:
    def __init__(self) -> None:
        self.users: dict[str, UserInDB] = {}

    def seed(
        self,
        full_name: str,
        email: str,
        role: UserRole,
        phone: str | None = None,
        preferred_language: str = "en",
        department: str = "general",
        is_active: bool = True,
    ) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        user = UserInDB(
            id=uid,
            full_name=full_name,
            email=email.lower(),
            password_hash=hash_password("Pass1234"),
            role=role,
            preferred_language=preferred_language,
            phone=phone,
            department=department,
            languages=[preferred_language],
            is_active=is_active,
            created_at=now,
            updated_at=now,
        )
        self.users[uid] = user
        return user

    async def create(self, payload: UserCreate) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        user = UserInDB(
            id=uid,
            full_name=payload.full_name,
            email=str(payload.email).lower(),
            password_hash=payload.password_hash,
            role=UserRole(payload.role.value),
            preferred_language=payload.preferred_language,
            spoken_language=payload.spoken_language,
            phone=payload.phone,
            is_active=payload.is_active,
            department=payload.department,
            skills=payload.skills,
            languages=payload.languages,
            is_available=payload.is_available,
            max_capacity=payload.max_capacity,
            created_at=now,
            updated_at=now,
        )
        self.users[uid] = user
        return user

    async def get_by_id(self, user_id: str) -> UserInDB | None:
        return self.users.get(user_id)

    async def get_by_ids(self, user_ids: list[str]) -> dict[str, UserInDB]:
        return {uid: self.users[uid] for uid in user_ids if uid in self.users}

    async def get_by_email(self, email: str) -> UserInDB | None:
        target = email.lower()
        return next(
            (u for u in self.users.values() if str(u.email).lower() == target),
            None,
        )

    async def update(self, user_id: str, payload: UserUpdate) -> UserInDB | None:
        user = self.users.get(user_id)
        if user is None:
            return None
        updates = payload.model_dump(exclude_none=True)
        updated = user.model_copy(update={**updates, "updated_at": utc_now()})
        self.users[user_id] = updated
        return updated

    async def list_by_role(self, role: UserRole, limit: int = 50) -> list[UserPublic]:
        return [
            UserPublic.model_validate(u.model_dump())
            for u in self.users.values()
            if u.role == role
        ][:limit]


class _InboxTicketRepo:
    def __init__(self) -> None:
        self.tickets: dict[str, TicketDocument] = {}
        self.race_loser_next_claim: bool = False

    def seed(
        self,
        code: str,
        customer_id: str,
        assigned_employee_id: str | None = None,
        priority: TicketPriority = TicketPriority.MEDIUM,
        status: TicketStatus = TicketStatus.OPEN,
        detected_language: str = "en",
        created_offset_minutes: int = 0,
        sla_hours: int = 24,
        tags: list[str] | None = None,
    ) -> TicketDocument:
        now = utc_now()
        tid = str(ObjectId())
        doc = TicketDocument(
            id=tid,
            ticket_code=code,
            customer_id=customer_id,
            assigned_employee_id=assigned_employee_id,
            title=f"Issue {code}",
            description=f"Details for {code}",
            detected_language=detected_language,
            category="billing",
            priority=priority,
            status=status,
            sla_deadline=now + timedelta(hours=sla_hours),
            tags=tags or [],
            created_at=now - timedelta(minutes=created_offset_minutes),
            updated_at=now,
        )
        self.tickets[tid] = doc
        return doc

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
            tags=payload.tags,
            classification_source=payload.classification_source,
            created_at=now,
            updated_at=now,
        )
        self.tickets[tid] = doc
        return doc

    async def get_by_id(self, ticket_id: str) -> TicketDocument | None:
        return self.tickets.get(ticket_id)

    async def list_by_customer(
        self, customer_id: str, status: TicketStatus | None = None, skip: int = 0, limit: int = 20
    ) -> list[TicketDocument]:
        return [
            t
            for t in self.tickets.values()
            if t.customer_id == customer_id and (status is None or t.status == status)
        ][skip : skip + limit]

    async def list_by_employee(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        return [
            t
            for t in self.tickets.values()
            if t.assigned_employee_id == employee_id
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
        ][skip : skip + limit]

    async def update(self, ticket_id: str, payload: TicketUpdate) -> TicketDocument | None:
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
                "assignment_status": "unassigned",
                "status": TicketStatus.OPEN,
                "updated_at": utc_now(),
            }
        )
        self.tickets[ticket_id] = updated
        return updated

    async def claim_ticket(self, ticket_id: str, employee_id: str) -> TicketDocument | None:
        ticket = self.tickets.get(ticket_id)
        if ticket is None:
            return None
        if self.race_loser_next_claim:
            self.race_loser_next_claim = False
            return None
        if ticket.assigned_employee_id is not None and ticket.assigned_employee_id != employee_id:
            return None
        updated = ticket.model_copy(
            update={
                "assigned_employee_id": employee_id,
                "assignment_status": "assigned",
                "updated_at": utc_now(),
            }
        )
        self.tickets[ticket_id] = updated
        return updated

    @staticmethod
    def _matches_queue(
        t: TicketDocument, employee_id: str, queue: str, search: str | None = None
    ) -> bool:
        closed = {TicketStatus.RESOLVED, TicketStatus.CLOSED}
        if queue == "all_open":
            ok = t.status not in closed
        elif queue == "my":
            ok = t.assigned_employee_id == employee_id and t.status not in closed
        elif queue == "unassigned":
            ok = t.assigned_employee_id is None and t.status not in closed
        elif queue == "priority":
            ok = t.priority in {TicketPriority.URGENT, TicketPriority.HIGH} and t.status not in closed
        elif queue == "ai":
            ok = t.assigned_employee_id is None and t.status == TicketStatus.OPEN
        elif queue == "pending":
            ok = t.status == TicketStatus.PENDING
        elif queue == "resolved":
            ok = t.status in closed
        else:
            ok = True
        if not ok:
            return False
        if search and search.strip():
            s = search.strip().lower()
            haystack = " ".join(
                [t.ticket_code, t.title, t.description, t.order_ref or "", " ".join(t.tags)]
            ).lower()
            return s in haystack
        return True

    async def list_inbox_tickets(
        self,
        employee_id: str,
        queue: str = "all_open",
        sort_by: str = "oldest",
        search: str | None = None,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        matched = [
            t
            for t in self.tickets.values()
            if self._matches_queue(t, employee_id, queue, search)
            and (status is None or t.status == status)
            and (priority is None or t.priority == priority)
        ]
        order = {
            TicketPriority.URGENT: 0,
            TicketPriority.HIGH: 1,
            TicketPriority.MEDIUM: 2,
            TicketPriority.LOW: 3,
        }
        if sort_by == "newest":
            matched.sort(key=lambda t: t.created_at, reverse=True)
        elif sort_by == "sla":
            matched.sort(key=lambda t: t.sla_deadline)
        elif sort_by == "priority":
            matched.sort(key=lambda t: (order[t.priority], t.sla_deadline))
        else:
            matched.sort(key=lambda t: t.created_at)
        return matched[skip : skip + limit]

    async def count_inbox_tickets(
        self,
        employee_id: str,
        queue: str = "all_open",
        search: str | None = None,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
    ) -> int:
        return len(
            await self.list_inbox_tickets(
                employee_id=employee_id,
                queue=queue,
                search=search,
                status=status,
                priority=priority,
                skip=0,
                limit=1000,
            )
        )

    async def get_employee_queue_counts(self, employee_id: str) -> dict[str, int]:
        return {
            q: await self.count_inbox_tickets(employee_id, q)
            for q in ("all_open", "my", "unassigned", "priority", "ai", "pending", "resolved")
        }


class _InboxMessageRepo:
    def __init__(self) -> None:
        self.messages: list[MessageDocument] = []

    def seed(self, ticket_id: str, role: SenderRole, text: str, sender_id: str | None = None) -> None:
        self.messages.append(
            MessageDocument(
                id=str(ObjectId()),
                ticket_id=ticket_id,
                sender_role=role,
                sender_id=sender_id,
                original_text=text,
                language="en",
                channel=MessageChannel.CHAT,
                created_at=utc_now(),
            )
        )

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
        self.messages.append(doc)
        return doc

    async def list_by_ticket(self, ticket_id: str, limit: int = 100) -> list[MessageDocument]:
        return [m for m in self.messages if m.ticket_id == ticket_id][:limit]

    async def get_summaries_by_tickets(self, ticket_ids: list[str]) -> dict[str, dict[str, Any]]:
        out: dict[str, dict[str, Any]] = {}
        for tid in ticket_ids:
            msgs = [m for m in self.messages if m.ticket_id == tid]
            if not msgs:
                continue
            last = msgs[-1]
            out[tid] = {
                "count": len(msgs),
                "last_message_preview": last.original_text[:120],
                "last_message_sender": last.sender_role.value,
                "has_ai": any(m.sender_role == SenderRole.AI for m in msgs),
            }
        return out


class _InboxNoteRepo:
    def __init__(self) -> None:
        self.notes: list[InternalNoteDocument] = []

    async def create(self, payload: InternalNoteCreate) -> InternalNoteDocument:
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

    async def list_by_ticket(self, ticket_id: str, limit: int = 100) -> list[InternalNoteDocument]:
        return [n for n in self.notes if n.ticket_id == ticket_id][:limit]


class _InboxNotificationRepo:
    def __init__(self) -> None:
        self.notifications: list[NotificationDocument] = []

    async def create(self, payload: NotificationCreate) -> NotificationDocument:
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


class _InboxAuditRepo:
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


class _StubChat:
    def __init__(self, reply: str = "Polished reply.") -> None:
        self._client = SimpleNamespace(api_key="live-key")
        self.reply = reply
        self.fail: bool = False

    async def generate_reply(self, system_prompt: str, history: list) -> SimpleNamespace:
        if self.fail:
            raise SarvamServiceError("Sarvam down", status_code=503)
        return SimpleNamespace(content=self.reply, model="sarvam-105b")


class _StubTranslator:
    def __init__(self) -> None:
        self.fail: bool = False

    async def translate(
        self, text: str, target_language: str, source_language: str = "en"
    ) -> SimpleNamespace:
        if self.fail:
            raise SarvamServiceError("Translation failed", status_code=503)
        return SimpleNamespace(translated_text=f"[{target_language}] {text}")


class _StubControl:
    def ensure_operation_enabled(self, op: str) -> None:
        return None

    async def check_rate_limit(self, user_id: str, operation: str, limit_override: int | None = None) -> None:
        return None


@pytest.fixture
def inbox_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-secret-key-for-unit-tests-32chars")
    get_settings.cache_clear()

    user_repo = _InboxUserRepo()
    ticket_repo = _InboxTicketRepo()
    message_repo = _InboxMessageRepo()
    note_repo = _InboxNoteRepo()
    notification_repo = _InboxNotificationRepo()
    audit_repo = _InboxAuditRepo()
    chat = _StubChat()
    translator = _StubTranslator()
    control = _StubControl()

    emp1 = user_repo.seed("Priya Sharma", "priya@example.com", UserRole.EMPLOYEE, department="billing")
    emp2 = user_repo.seed("Rohan Verma", "rohan@example.com", UserRole.EMPLOYEE, department="delivery")
    inactive_emp = user_repo.seed("Old Agent", "old@example.com", UserRole.EMPLOYEE, is_active=False)
    cust = user_repo.seed(
        "Aarav Mehta",
        "aarav@example.com",
        UserRole.CUSTOMER,
        phone="+919876543210",
        preferred_language="hi",
    )

    t_emp1 = {"Authorization": f"Bearer {create_access_token(emp1.id, 'employee')[0]}"}
    t_emp2 = {"Authorization": f"Bearer {create_access_token(emp2.id, 'employee')[0]}"}

    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[get_ticket_repository] = lambda: ticket_repo
    app.dependency_overrides[get_message_repository] = lambda: message_repo
    app.dependency_overrides[get_internal_note_repository] = lambda: note_repo
    app.dependency_overrides[get_notification_repository] = lambda: notification_repo
    app.dependency_overrides[get_audit_repository] = lambda: audit_repo
    app.dependency_overrides[get_chat_service] = lambda: chat
    app.dependency_overrides[get_translation_service] = lambda: translator
    app.dependency_overrides[get_sarvam_control_service] = lambda: control

    with TestClient(app) as client:
        yield {
            "client": client,
            "user_repo": user_repo,
            "ticket_repo": ticket_repo,
            "message_repo": message_repo,
            "note_repo": note_repo,
            "notification_repo": notification_repo,
            "audit_repo": audit_repo,
            "chat": chat,
            "translator": translator,
            "emp1": emp1,
            "emp2": emp2,
            "inactive_emp": inactive_emp,
            "cust": cust,
            "t_emp1": t_emp1,
            "t_emp2": t_emp2,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_user_and_ticket_repo_bson_datetime_and_atomic_claim() -> None:
    user_col = _FakeCollection()
    user_repo = UserRepository(user_col)  # type: ignore[arg-type]
    created_user = await user_repo.create(
        UserCreate(
            full_name="Guest One",
            email="guest@example.com",
            password_hash="hash",
            phone="+919911223344",
            department="billing",
            skills=["refund"],
            languages=["hi", "en"],
            is_available=True,
            max_capacity=15,
        )
    )
    assert created_user.phone == "+919911223344"
    assert created_user.department == "billing"
    assert created_user.skills == ["refund"]
    assert created_user.max_capacity == 15

    ticket_col = _FakeCollection()
    ticket_repo = TicketRepository(ticket_col)  # type: ignore[arg-type]
    emp1 = str(ObjectId())
    emp2 = str(ObjectId())
    ticket = await ticket_repo.create(
        TicketCreate(
            ticket_code="SS-LIVE1",
            customer_id=created_user.id,
            title="Charged twice",
            description="Double charge happened",
            sla_deadline=utc_now() + timedelta(hours=24),
        )
    )

    new_deadline = utc_now() + timedelta(hours=2)
    await ticket_repo.update(
        ticket.id,
        TicketUpdate(priority=TicketPriority.URGENT, sla_deadline=new_deadline),
    )
    raw = ticket_col.docs[0]
    assert isinstance(raw["sla_deadline"], datetime)
    assert raw["priority"] == "urgent"

    claimed1 = await ticket_repo.claim_ticket(ticket.id, emp1)
    assert claimed1 is not None and claimed1.assigned_employee_id == emp1

    # Idempotent for owner, rejected atomically for peer
    assert await ticket_repo.claim_ticket(ticket.id, emp1) is not None
    assert await ticket_repo.claim_ticket(ticket.id, emp2) is None


def test_queue_filtering_counts_sort_and_enrichment(inbox_env) -> None:
    client = inbox_env["client"]
    ticket_repo = inbox_env["ticket_repo"]
    message_repo = inbox_env["message_repo"]
    emp1 = inbox_env["emp1"]
    emp2 = inbox_env["emp2"]
    cust = inbox_env["cust"]
    t_emp1 = inbox_env["t_emp1"]

    t_my = ticket_repo.seed(
        "SS-101", cust.id, emp1.id, TicketPriority.URGENT, TicketStatus.IN_PROGRESS, created_offset_minutes=60, sla_hours=2, tags=["vip"]
    )
    t_unassigned_ai = ticket_repo.seed(
        "SS-102", cust.id, None, TicketPriority.MEDIUM, TicketStatus.OPEN, created_offset_minutes=30, sla_hours=24
    )
    t_peer = ticket_repo.seed(
        "SS-103", cust.id, emp2.id, TicketPriority.HIGH, TicketStatus.PENDING, created_offset_minutes=10, sla_hours=6
    )
    ticket_repo.seed(
        "SS-104", cust.id, emp1.id, TicketPriority.LOW, TicketStatus.RESOLVED, created_offset_minutes=90, sla_hours=48
    )

    message_repo.seed(t_my.id, SenderRole.CUSTOMER, "Need refund ASAP", cust.id)
    message_repo.seed(t_my.id, SenderRole.EMPLOYEE, "Checking now", emp1.id)
    message_repo.seed(t_unassigned_ai.id, SenderRole.CUSTOMER, "Where is my order?", cust.id)
    message_repo.seed(t_unassigned_ai.id, SenderRole.AI, "Let me check tracking.", None)

    counts = client.get("/api/v1/employee/tickets/counts", headers=t_emp1)
    assert counts.status_code == 200
    assert counts.json() == {
        "all_open": 3,
        "my": 1,
        "unassigned": 1,
        "priority": 2,
        "ai": 1,
        "pending": 1,
        "resolved": 1,
    }

    ai_queue = client.get("/api/v1/employee/tickets?queue=ai", headers=t_emp1).json()
    assert ai_queue["total"] == 1
    item = ai_queue["items"][0]
    assert item["ticket_code"] == "SS-102"
    assert item["customer_name"] == "Aarav Mehta"
    assert item["customer_email"] == "aarav@example.com"
    assert item["customer_phone"] == "+919876543210"
    assert item["assigned_employee_name"] is None
    assert item["last_message_preview"] == "Let me check tracking."
    assert item["last_message_sender"] == "ai"
    assert item["message_count"] == 2
    assert item["handled_by"] == "ai"

    my_queue = client.get("/api/v1/employee/tickets?queue=my&search=vip", headers=t_emp1).json()
    assert my_queue["total"] == 1
    assert my_queue["items"][0]["assigned_employee_name"] == "Priya Sharma"
    assert my_queue["items"][0]["handled_by"] == "human"

    priority_sorted = client.get(
        "/api/v1/employee/tickets?queue=all_open&sort=priority", headers=t_emp1
    ).json()["items"]
    assert [t["ticket_code"] for t in priority_sorted] == ["SS-101", "SS-103", "SS-102"]

    # Read-only peeking works for peer tickets
    assert client.get(f"/api/v1/employee/tickets/{t_peer.id}", headers=t_emp1).status_code == 200
    assert client.get(f"/api/v1/employee/tickets/{t_peer.id}/messages", headers=t_emp1).status_code == 200
    assert client.get(f"/api/v1/employee/tickets/{t_peer.id}/notes", headers=t_emp1).status_code == 200


def test_claim_conflict_teammates_transfer_priority_tags(inbox_env) -> None:
    client = inbox_env["client"]
    ticket_repo = inbox_env["ticket_repo"]
    emp1 = inbox_env["emp1"]
    emp2 = inbox_env["emp2"]
    cust = inbox_env["cust"]
    t_emp1 = inbox_env["t_emp1"]
    t_emp2 = inbox_env["t_emp2"]

    ticket = ticket_repo.seed("SS-201", cust.id, None, TicketPriority.MEDIUM, TicketStatus.OPEN)

    # Atomic claim by emp1 succeeds
    claim1 = client.post(f"/api/v1/employee/tickets/{ticket.id}/claim", headers=t_emp1)
    assert claim1.status_code == 200
    assert claim1.json()["assigned_employee_id"] == emp1.id
    assert claim1.json()["status"] == "assigned"

    # Peer claim returns 409 naming owner
    claim2 = client.post(f"/api/v1/employee/tickets/{ticket.id}/claim", headers=t_emp2)
    assert claim2.status_code == 409
    assert "Priya Sharma" in claim2.json()["detail"]

    # Teammates list excludes inactive agents and reports active ticket count
    teammates = client.get("/api/v1/employee/teammates", headers=t_emp1)
    assert teammates.status_code == 200
    tm_by_email = {t["email"]: t for t in teammates.json()}
    assert "old@example.com" not in tm_by_email
    assert tm_by_email["priya@example.com"]["active_ticket_count"] == 1
    assert tm_by_email["rohan@example.com"]["active_ticket_count"] == 0

    # Transfer to emp2 with internal note
    transfer = client.post(
        f"/api/v1/employee/tickets/{ticket.id}/transfer",
        headers=t_emp1,
        json={"target_employee_id": emp2.id, "note_text": "Escalating to delivery specialist."},
    )
    assert transfer.status_code == 200
    assert transfer.json()["assigned_employee_id"] == emp2.id
    assert transfer.json()["assigned_employee_name"] == "Rohan Verma"
    assert len(inbox_env["note_repo"].notes) == 1
    assert len(inbox_env["notification_repo"].notifications) == 2

    # Transfer with null returns to unassigned open queue
    unassign = client.post(
        f"/api/v1/employee/tickets/{ticket.id}/transfer",
        headers=t_emp2,
        json={"target_employee_id": None},
    )
    assert unassign.status_code == 200
    assert unassign.json()["assigned_employee_id"] is None
    assert unassign.json()["status"] == "open"

    # Priority update recomputes SLA deadline
    before_sla = datetime.fromisoformat(unassign.json()["sla_deadline"].replace("Z", "+00:00"))
    prio = client.patch(
        f"/api/v1/employee/tickets/{ticket.id}/priority",
        headers=t_emp1,
        json={"priority": "urgent"},
    )
    assert prio.status_code == 200
    assert prio.json()["priority"] == "urgent"
    after_sla = datetime.fromisoformat(prio.json()["sla_deadline"].replace("Z", "+00:00"))
    assert after_sla < before_sla

    # Tags update cleans, lowercases, deduplicates, caps at 10
    tags = client.patch(
        f"/api/v1/employee/tickets/{ticket.id}/tags",
        headers=t_emp1,
        json={"tags": [" VIP ", "vip", "Refund", "", "t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9"]},
    )
    assert tags.status_code == 200
    tag_list = tags.json()["tags"]
    assert tag_list[:2] == ["vip", "refund"]
    assert len(tag_list) == 10


def test_reply_race_409_and_graceful_translation_fallback(inbox_env) -> None:
    client = inbox_env["client"]
    ticket_repo = inbox_env["ticket_repo"]
    translator = inbox_env["translator"]
    cust = inbox_env["cust"]
    t_emp1 = inbox_env["t_emp1"]

    raced = ticket_repo.seed("SS-301", cust.id, None, TicketPriority.MEDIUM, TicketStatus.OPEN, detected_language="hi")
    ticket_repo.race_loser_next_claim = True
    race_res = client.post(
        f"/api/v1/employee/tickets/{raced.id}/reply",
        headers=t_emp1,
        json={"message_text": "I got this!"},
    )
    assert race_res.status_code == 409

    # Translation success keeps original_text English and populates translated_text
    ok_res = client.post(
        f"/api/v1/employee/tickets/{raced.id}/reply",
        headers=t_emp1,
        json={"message_text": "We processed your refund."},
    )
    assert ok_res.status_code == 201
    assert ok_res.json()["original_text"] == "We processed your refund."
    assert ok_res.json()["translated_text"] == "[hi] We processed your refund."

    # Translation failure falls back gracefully so reply still persists
    translator.fail = True
    fallback_res = client.post(
        f"/api/v1/employee/tickets/{raced.id}/reply",
        headers=t_emp1,
        json={"message_text": "Please check your bank account."},
    )
    assert fallback_res.status_code == 201
    assert fallback_res.json()["original_text"] == "Please check your bank account."
    assert fallback_res.json()["translated_text"] is None


def test_widget_phone_persistence_and_auto_priority(inbox_env) -> None:
    client = inbox_env["client"]
    ticket_repo = inbox_env["ticket_repo"]

    # Create guest with phone
    ident = client.post(
        "/api/v1/widget/identify",
        json={"full_name": "Neha Kapoor", "email": "neha@example.com", "phone": "+919800000001"},
    )
    assert ident.status_code == 200
    assert ident.json()["customer"]["phone"] == "+919800000001"

    # Returning guest updates phone
    ident2 = client.post(
        "/api/v1/widget/identify",
        json={"full_name": "Neha Kapoor", "email": "neha@example.com", "phone": "+919800000002"},
    )
    assert ident2.status_code == 200
    assert ident2.json()["is_returning"] is True
    assert ident2.json()["customer"]["phone"] == "+919800000002"

    # Urgent keyword -> URGENT priority with 2h SLA
    urgent_chat = client.post(
        "/api/v1/widget/chat",
        json={
            "full_name": "Neha Kapoor",
            "email": "neha@example.com",
            "message": "I was charged twice for my order, this is fraud!",
        },
    )
    assert urgent_chat.status_code == 200
    urgent_ticket = ticket_repo.tickets[urgent_chat.json()["ticket_id"]]
    assert urgent_ticket.priority == TicketPriority.URGENT
    assert (urgent_ticket.sla_deadline - urgent_ticket.created_at) < timedelta(hours=3)

    # High keyword -> HIGH priority with 6h SLA
    high_chat = client.post(
        "/api/v1/widget/chat",
        json={
            "full_name": "Neha Kapoor",
            "email": "neha@example.com",
            "message": "My package arrived damaged and missing parts.",
        },
    )
    assert high_chat.status_code == 200
    high_ticket = ticket_repo.tickets[high_chat.json()["ticket_id"]]
    assert high_ticket.priority == TicketPriority.HIGH
    assert timedelta(hours=5) < (high_ticket.sla_deadline - high_ticket.created_at) < timedelta(hours=7)

    # Low keyword + human escalation -> bumps to HIGH, stays open unassigned
    low_escalate = client.post(
        "/api/v1/widget/chat",
        json={
            "full_name": "Neha Kapoor",
            "email": "neha@example.com",
            "message": "General question, can I talk to a human agent?",
        },
    )
    assert low_escalate.status_code == 200
    assert low_escalate.json()["needs_human"] is True
    esc_ticket = ticket_repo.tickets[low_escalate.json()["ticket_id"]]
    assert esc_ticket.status == TicketStatus.OPEN
    assert esc_ticket.assigned_employee_id is None
    assert esc_ticket.priority == TicketPriority.HIGH


def test_ai_transform_modes_and_unavailable_503(inbox_env) -> None:
    client = inbox_env["client"]
    ticket_repo = inbox_env["ticket_repo"]
    chat = inbox_env["chat"]
    cust = inbox_env["cust"]
    t_emp1 = inbox_env["t_emp1"]

    ticket = ticket_repo.seed("SS-401", cust.id, None, TicketPriority.MEDIUM, TicketStatus.OPEN)

    polite = client.post(
        "/api/v1/employee/ai/transform",
        headers=t_emp1,
        json={"text": "wait 2 days", "mode": "polite"},
    )
    assert polite.status_code == 200
    assert polite.json()["result_text"] == "Polished reply."
    assert polite.json()["title"] is None

    chat.reply = '{"title": "Refund Follow-up", "note": "Customer needs status in 48h."}'
    summary = client.post(
        "/api/v1/employee/ai/transform",
        headers=t_emp1,
        json={"text": "summarize handoff", "mode": "summarize_to_note", "ticket_id": ticket.id},
    )
    assert summary.status_code == 200
    assert summary.json()["title"] == "Refund Follow-up"
    assert summary.json()["result_text"] == "Customer needs status in 48h."

    chat.fail = True
    unavailable = client.post(
        "/api/v1/employee/ai/transform",
        headers=t_emp1,
        json={"text": "hello", "mode": "grammar"},
    )
    assert unavailable.status_code == 503
