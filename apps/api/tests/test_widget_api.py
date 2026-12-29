from types import SimpleNamespace

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.ai import (
    get_chat_service,
    get_sarvam_control_service,
    get_speech_service,
    get_translation_service,
)
from app.api.dependencies.auth import get_user_repository
from app.api.dependencies.repositories import (
    get_audit_repository,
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
from app.models.user import UserCreate, UserInDB, UserRole, UserUpdate
from app.services.ai.control import SarvamControlService


class InMemoryUserRepo:
    def __init__(self) -> None:
        self.users: dict[str, UserInDB] = {}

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
            phone=payload.phone,
            is_active=payload.is_active,
            created_at=now,
            updated_at=now,
        )
        self.users[uid] = user
        return user

    async def update(self, user_id: str, payload: UserUpdate) -> UserInDB | None:
        user = self.users.get(user_id)
        if user is None:
            return None
        updates = payload.model_dump(exclude_none=True)
        updated = user.model_copy(update={**updates, "updated_at": utc_now()})
        self.users[user_id] = updated
        return updated

    def seed_employee(self, full_name: str, email: str) -> UserInDB:
        now = utc_now()
        uid = str(ObjectId())
        user = UserInDB(
            id=uid,
            full_name=full_name,
            email=email.lower(),
            password_hash=hash_password("Password123"),
            role=UserRole.EMPLOYEE,
            preferred_language="en",
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        self.users[uid] = user
        return user

    async def get_by_id(self, user_id: str) -> UserInDB | None:
        return self.users.get(user_id)

    async def get_by_email(self, email: str) -> UserInDB | None:
        target = email.lower()
        for user in self.users.values():
            if str(user.email).lower() == target:
                return user
        return None


class InMemoryTicketRepo:
    def __init__(self) -> None:
        self.tickets: dict[str, TicketDocument] = {}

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
            created_at=now,
            updated_at=now,
        )
        self.tickets[tid] = doc
        return doc

    async def get_by_id(self, ticket_id: str) -> TicketDocument | None:
        return self.tickets.get(ticket_id)

    async def list_by_customer(
        self,
        customer_id: str,
        status: TicketStatus | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        matched = [
            t
            for t in sorted(
                self.tickets.values(),
                key=lambda item: item.created_at,
                reverse=True,
            )
            if t.customer_id == customer_id
            and (status is None or t.status == status)
        ]
        return matched[skip : skip + limit]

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
            for t in sorted(
                self.tickets.values(),
                key=lambda item: item.created_at,
                reverse=True,
            )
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
        return len(
            await self.list_employee_queue(
                employee_id=employee_id,
                status=status,
                priority=priority,
                include_unassigned=include_unassigned,
                skip=0,
                limit=1000,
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

    async def claim_ticket(
        self, ticket_id: str, employee_id: str
    ) -> TicketDocument | None:
        ticket = self.tickets.get(ticket_id)
        if ticket is None:
            return None
        if (
            ticket.assigned_employee_id is not None
            and ticket.assigned_employee_id != employee_id
        ):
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


class InMemoryMessageRepo:
    def __init__(self) -> None:
        self.messages: list[MessageDocument] = []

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

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[MessageDocument]:
        return [m for m in self.messages if m.ticket_id == ticket_id][:limit]


class InMemoryNotificationRepo:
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


class InMemoryAuditRepo:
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


class StubChatService:
    def __init__(self, api_key: str = "test-key", content: str = "I can help with your order.") -> None:
        self._client = SimpleNamespace(api_key=api_key)
        self.content = content
        self.last_system_prompt: str | None = None

    async def generate_reply(self, system_prompt: str, history: list) -> SimpleNamespace:
        self.last_system_prompt = system_prompt
        return SimpleNamespace(content=self.content, model="sarvam-105b")


class StubTranslationService:
    def __init__(self) -> None:
        self.calls: list[dict[str, str]] = []

    async def translate(
        self,
        text: str,
        target_language: str,
        source_language: str = "en",
    ) -> SimpleNamespace:
        self.calls.append(
            {
                "text": text,
                "target_language": target_language,
                "source_language": source_language,
            }
        )
        return SimpleNamespace(translated_text=f"[{target_language}] {text}")


class StubSpeechService:
    async def transcribe(
        self,
        audio_bytes: bytes,
        filename: str,
        content_type: str | None = None,
        language_code: str | None = None,
    ) -> SimpleNamespace:
        return SimpleNamespace(
            transcript="Mera order late hai",
            detected_language=language_code or "hi-IN",
            model="saaras:v4",
        )


@pytest.fixture
def widget_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key-for-unit-tests-32chars",
    )
    get_settings.cache_clear()

    user_repo = InMemoryUserRepo()
    ticket_repo = InMemoryTicketRepo()
    message_repo = InMemoryMessageRepo()
    notification_repo = InMemoryNotificationRepo()
    audit_repo = InMemoryAuditRepo()
    chat_service = StubChatService()
    translation_service = StubTranslationService()
    speech_service = StubSpeechService()
    control_service = SarvamControlService()

    emp1 = user_repo.seed_employee("Priya Sharma", "priya@example.com")
    emp2 = user_repo.seed_employee("Rohan Verma", "rohan@example.com")
    t_emp1 = {"Authorization": f"Bearer {create_access_token(emp1.id, 'employee')[0]}"}
    t_emp2 = {"Authorization": f"Bearer {create_access_token(emp2.id, 'employee')[0]}"}

    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[get_ticket_repository] = lambda: ticket_repo
    app.dependency_overrides[get_message_repository] = lambda: message_repo
    app.dependency_overrides[get_notification_repository] = lambda: notification_repo
    app.dependency_overrides[get_audit_repository] = lambda: audit_repo
    app.dependency_overrides[get_chat_service] = lambda: chat_service
    app.dependency_overrides[get_translation_service] = lambda: translation_service
    app.dependency_overrides[get_speech_service] = lambda: speech_service
    app.dependency_overrides[get_sarvam_control_service] = lambda: control_service

    with TestClient(app) as client:
        yield {
            "client": client,
            "user_repo": user_repo,
            "ticket_repo": ticket_repo,
            "message_repo": message_repo,
            "notification_repo": notification_repo,
            "audit_repo": audit_repo,
            "chat_service": chat_service,
            "translation_service": translation_service,
            "emp1": emp1,
            "emp2": emp2,
            "t_emp1": t_emp1,
            "t_emp2": t_emp2,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_widget_identify_new_and_returning(widget_env) -> None:
    client = widget_env["client"]

    # First identify creates a new guest customer without exposing password_hash.
    res1 = client.post(
        "/api/v1/widget/identify",
        json={"full_name": "Aarav Mehta", "email": "aarav@example.com", "phone": "+919876543210"},
    )
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["is_returning"] is False
    assert body1["customer"]["email"] == "aarav@example.com"
    assert body1["customer"]["preferred_language"] == "en"
    assert "password_hash" not in body1["customer"]
    assert body1["tickets"] == []

    # Second identify marks customer as returning.
    res2 = client.post(
        "/api/v1/widget/identify",
        json={"full_name": "Aarav Mehta", "email": "aarav@example.com"},
    )
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["is_returning"] is True
    assert body2["customer"]["id"] == body1["customer"]["id"]

    # Unknown email returns empty ticket list.
    unknown = client.get("/api/v1/widget/tickets?email=nobody@example.com")
    assert unknown.status_code == 200
    assert unknown.json() == []


def test_widget_chat_translation_escalation_and_missing_key(widget_env) -> None:
    client = widget_env["client"]
    chat_service = widget_env["chat_service"]
    translation_service = widget_env["translation_service"]

    # Fail fast with 503 if Sarvam API key is missing (no secret name leak).
    chat_service._client.api_key = ""
    missing = client.post(
        "/api/v1/widget/chat",
        json={
            "full_name": "Meera Nair",
            "email": "meera@example.com",
            "message": "Where is my parcel?",
        },
    )
    assert missing.status_code == 503
    assert "SARVAM_API_KEY" not in missing.json()["detail"]

    # Enable key, trigger long Hindi reply and human escalation keyword.
    chat_service._client.api_key = "live-key"
    chat_service.content = "A" * 1100
    res = client.post(
        "/api/v1/widget/chat",
        json={
            "full_name": "Meera Nair",
            "email": "meera@example.com",
            "phone": "+919900112233",
            "order_ref": "ORD-404",
            "category": "delivery",
            "preferred_language": "hi",
            "message": "Please escalate me to a human agent about ORD-404.",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "completed"
    assert body["ticket_status"] == "open"
    assert body["needs_human"] is True
    assert body["language"] == "hi"
    assert body["ticket_code"].startswith("SS-")
    assert len(translation_service.calls) == 1
    assert len(translation_service.calls[0]["text"]) == 950
    assert "ORD-404" in (chat_service.last_system_prompt or "")
    assert "+919900112233" in (chat_service.last_system_prompt or "")

    # Messages endpoint verifies email ownership.
    ticket_id = body["ticket_id"]
    msgs_ok = client.get(
        f"/api/v1/widget/tickets/{ticket_id}/messages?email=meera@example.com"
    )
    assert msgs_ok.status_code == 200
    assert len(msgs_ok.json()) == 2

    client.post(
        "/api/v1/widget/identify",
        json={"full_name": "Other User", "email": "other@example.com"},
    )
    msgs_forbidden = client.get(
        f"/api/v1/widget/tickets/{ticket_id}/messages?email=other@example.com"
    )
    assert msgs_forbidden.status_code == 403


def test_widget_voice_transcribe_public(widget_env) -> None:
    client = widget_env["client"]
    res = client.post(
        "/api/v1/widget/voice/transcribe",
        files={"file": ("sample.wav", b"RIFFfakewav", "audio/wav")},
        data={"language_code": "hi-IN"},
    )
    assert res.status_code == 200
    assert res.json()["transcript"] == "Mera order late hai"
    assert res.json()["detected_language"] == "hi-IN"


def test_employee_queue_reply_auto_assign_and_resolve_notification(widget_env) -> None:
    client = widget_env["client"]
    t_emp1 = widget_env["t_emp1"]
    t_emp2 = widget_env["t_emp2"]
    emp1 = widget_env["emp1"]
    notification_repo = widget_env["notification_repo"]
    audit_repo = widget_env["audit_repo"]

    # Incoming widget chat creates an unassigned open ticket.
    chat_res = client.post(
        "/api/v1/widget/chat",
        json={
            "full_name": "Karan Joshi",
            "email": "karan@example.com",
            "message": "My refund has not arrived yet.",
        },
    )
    assert chat_res.status_code == 200
    ticket_id = chat_res.json()["ticket_id"]
    ticket_code = chat_res.json()["ticket_code"]

    # Shared queue shows unassigned open tickets by default.
    queue_default = client.get("/api/v1/employee/tickets", headers=t_emp1).json()
    assert queue_default["total"] == 1
    assert queue_default["items"][0]["id"] == ticket_id

    queue_assigned_only = client.get(
        "/api/v1/employee/tickets?include_unassigned=false", headers=t_emp1
    ).json()
    assert queue_assigned_only["total"] == 0

    # Employee 1 replies -> auto-assigns and transitions open -> in_progress.
    reply_res = client.post(
        f"/api/v1/employee/tickets/{ticket_id}/reply",
        headers=t_emp1,
        json={"message_text": "We have initiated your refund. It will arrive in 3 days."},
    )
    assert reply_res.status_code == 201
    assert reply_res.json()["sender_role"] == "employee"

    ticket_after = client.get(f"/api/v1/employee/tickets/{ticket_id}", headers=t_emp1).json()
    assert ticket_after["assigned_employee_id"] == emp1.id
    assert ticket_after["status"] == "in_progress"

    # Employee 2 cannot reply to a ticket already assigned to Employee 1.
    blocked = client.post(
        f"/api/v1/employee/tickets/{ticket_id}/reply",
        headers=t_emp2,
        json={"message_text": "Hijacking ticket"},
    )
    assert blocked.status_code == 403

    # Widget customer sees the employee reply in ticket messages.
    cust_msgs = client.get(
        f"/api/v1/widget/tickets/{ticket_id}/messages?email=karan@example.com"
    ).json()
    assert any(m["sender_role"] == "employee" for m in cust_msgs)

    # Employee 1 resolves ticket -> resolution notification + audit log created.
    resolve_res = client.patch(
        f"/api/v1/employee/tickets/{ticket_id}/status",
        headers=t_emp1,
        json={"status": "resolved"},
    )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "resolved"

    assert len(notification_repo.notifications) == 1
    notif = notification_repo.notifications[0]
    assert "karan@example.com" in notif.message
    assert ticket_code in notif.message
    assert any(a.action_type == "resolution_notification_queued" for a in audit_repo.logs)
