import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.ai import get_chat_service, get_translation_service
from app.api.dependencies.auth import get_user_repository
from app.api.dependencies.repositories import (
    get_message_repository,
    get_notification_repository,
    get_ticket_repository,
)
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.serialization import utc_now
from app.main import app
from app.models.message import MessageCreate, MessageDocument
from app.models.notification import NotificationCreate, NotificationDocument
from app.models.ticket import TicketCreate, TicketDocument, TicketStatus
from app.models.user import UserCreate, UserInDB, UserRole, UserUpdate
from app.services.ai.schemas import SarvamChatResult, TranslationResult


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

    async def update(self, user_id: str, payload: UserUpdate) -> UserInDB | None:
        user = self.users.get(user_id)
        if user is None:
            return None
        updates = payload.model_dump(exclude_none=True)
        updated = user.model_copy(update={**updates, "updated_at": utc_now()})
        self.users[user_id] = updated
        return updated


class MockTicketRepo:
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
            for t in reversed(list(self.tickets.values()))
            if t.customer_id == customer_id
            and (status is None or t.status == status)
        ]
        return matched[skip : skip + limit]

    async def count_by_customer(
        self, customer_id: str, status: TicketStatus | None = None
    ) -> int:
        return sum(
            1
            for t in self.tickets.values()
            if t.customer_id == customer_id
            and (status is None or t.status == status)
        )


class MockMessageRepo:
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


class MockNotificationRepo:
    def __init__(self) -> None:
        self.notifications: dict[str, NotificationDocument] = {}

    def seed(self, user_id: str, message: str) -> NotificationDocument:
        nid = str(ObjectId())
        doc = NotificationDocument(
            id=nid,
            user_id=user_id,
            message=message,
            notification_type="ticket_update",
            is_read=False,
            created_at=utc_now(),
        )
        self.notifications[nid] = doc
        return doc

    async def create(
        self, payload: NotificationCreate
    ) -> NotificationDocument:
        nid = str(ObjectId())
        doc = NotificationDocument(
            id=nid,
            user_id=payload.user_id,
            message=payload.message,
            notification_type=payload.notification_type,
            is_read=payload.is_read,
            created_at=utc_now(),
        )
        self.notifications[nid] = doc
        return doc

    async def list_by_user(
        self, user_id: str, unread_only: bool = False, limit: int = 50
    ) -> list[NotificationDocument]:
        return [
            n
            for n in self.notifications.values()
            if n.user_id == user_id and (not unread_only or not n.is_read)
        ][:limit]

    async def get_by_id(
        self, notification_id: str
    ) -> NotificationDocument | None:
        return self.notifications.get(notification_id)

    async def mark_as_read(
        self, notification_id: str
    ) -> NotificationDocument | None:
        n = self.notifications.get(notification_id)
        if n is None:
            return None
        updated = n.model_copy(update={"is_read": True})
        self.notifications[notification_id] = updated
        return updated


class MockChatService:
    async def generate_reply(self, system_prompt: str, history: list) -> SarvamChatResult:
        return SarvamChatResult(
            content="We have recorded your inquiry. Please allow 24 hours for verification.",
            model="sarvam-105b",
            finish_reason="stop",
        )


class MockTranslationService:
    async def translate(
        self, text: str, target_language: str, source_language: str = "auto"
    ) -> TranslationResult:
        return TranslationResult(
            original_text=text,
            translated_text=text,
            source_language=source_language,
            target_language=target_language,
            model="mayura:v1",
        )


@pytest.fixture
def customer_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key-for-unit-tests-32chars",
    )
    get_settings.cache_clear()

    user_repo = MockUserRepo()
    ticket_repo = MockTicketRepo()
    message_repo = MockMessageRepo()
    notif_repo = MockNotificationRepo()

    c1 = user_repo.seed("Aarav Mehta", "aarav@example.com", UserRole.CUSTOMER)
    c2 = user_repo.seed("Kavita Nair", "kavita@example.com", UserRole.CUSTOMER)
    emp = user_repo.seed("Priya Sharma", "priya@example.com", UserRole.EMPLOYEE)

    t1, _ = create_access_token(c1.id, "customer")
    t2, _ = create_access_token(c2.id, "customer")
    te, _ = create_access_token(emp.id, "employee")

    app.dependency_overrides[get_user_repository] = lambda: user_repo
    app.dependency_overrides[get_ticket_repository] = lambda: ticket_repo
    app.dependency_overrides[get_message_repository] = lambda: message_repo
    app.dependency_overrides[get_notification_repository] = lambda: notif_repo
    app.dependency_overrides[get_chat_service] = lambda: MockChatService()
    app.dependency_overrides[get_translation_service] = (
        lambda: MockTranslationService()
    )

    with TestClient(app) as client:
        yield {
            "client": client,
            "c1": c1,
            "c2": c2,
            "t1": {"Authorization": f"Bearer {t1}"},
            "t2": {"Authorization": f"Bearer {t2}"},
            "te": {"Authorization": f"Bearer {te}"},
            "notif_repo": notif_repo,
            "message_repo": message_repo,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_customer_auth_and_profile(customer_env) -> None:
    client = customer_env["client"]
    t1 = customer_env["t1"]
    te = customer_env["te"]

    assert client.get("/api/v1/customer/profile").status_code == 401
    assert client.get("/api/v1/customer/profile", headers=te).status_code == 403

    res = client.get("/api/v1/customer/profile", headers=t1)
    assert res.status_code == 200
    assert res.json()["email"] == "aarav@example.com"
    assert "password_hash" not in res.json()

    patch_res = client.patch(
        "/api/v1/customer/profile",
        headers=t1,
        json={"full_name": "Aarav M.", "preferred_language": "hi"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["full_name"] == "Aarav M."
    assert patch_res.json()["preferred_language"] == "hi"


def test_customer_tickets_crud_filtering_and_ownership(customer_env) -> None:
    client = customer_env["client"]
    t1 = customer_env["t1"]
    t2 = customer_env["t2"]
    c1 = customer_env["c1"]

    created = client.post(
        "/api/v1/customer/tickets",
        headers=t1,
        json={
            "title": "Duplicate invoice charge",
            "description": "Charged twice on order ORD-9102.",
            "order_ref": "ORD-9102",
            "category": "billing",
            "detected_language": "hi",
        },
    )
    assert created.status_code == 201
    ticket = created.json()
    assert ticket["ticket_code"].startswith("SS-")
    assert ticket["customer_id"] == c1.id
    assert ticket["status"] == "open"
    assert ticket["priority"] == "medium"
    assert ticket["detected_language"] == "hi"

    # Second ticket for pagination
    client.post(
        "/api/v1/customer/tickets",
        headers=t1,
        json={
            "title": "Delivery address update",
            "description": "Need to change apartment number.",
        },
    )

    listed = client.get(
        "/api/v1/customer/tickets?status=open&skip=0&limit=1", headers=t1
    )
    assert listed.status_code == 200
    assert listed.json()["total"] == 2
    assert len(listed.json()["items"]) == 1

    # Another customer cannot view c1's ticket
    forbidden = client.get(
        f"/api/v1/customer/tickets/{ticket['id']}", headers=t2
    )
    assert forbidden.status_code == 403

    # Nonexistent ticket returns 404
    assert (
        client.get(
            f"/api/v1/customer/tickets/{ObjectId()}", headers=t1
        ).status_code
        == 404
    )


def test_customer_messages_and_ai_chat_placeholder(customer_env) -> None:
    client = customer_env["client"]
    t1 = customer_env["t1"]
    t2 = customer_env["t2"]
    message_repo = customer_env["message_repo"]

    ticket = client.post(
        "/api/v1/customer/tickets",
        headers=t1,
        json={
            "title": "Refund status",
            "description": "Waiting for UPI refund.",
        },
    ).json()

    msg_res = client.post(
        f"/api/v1/customer/tickets/{ticket['id']}/messages",
        headers=t1,
        json={
            "original_text": "मेरा रिफंड अभी तक नहीं आया।",
            "language": "hi",
            "channel": "chat",
        },
    )
    assert msg_res.status_code == 201
    assert msg_res.json()["original_text"] == "मेरा रिफंड अभी तक नहीं आया।"
    assert msg_res.json()["language"] == "hi"

    # Other customer blocked from reading/posting messages
    assert (
        client.get(
            f"/api/v1/customer/tickets/{ticket['id']}/messages", headers=t2
        ).status_code
        == 403
    )

    # AI chat persists both customer and AI messages using Sarvam 105B
    chat_res = client.post(
        "/api/v1/customer/ai-chat",
        headers=t1,
        json={
            "message": "Please check my refund status.",
            "ticket_id": ticket["id"],
            "preferred_language": "en",
        },
    )
    assert chat_res.status_code == 200
    chat_body = chat_res.json()
    assert chat_body["status"] == "completed"
    assert chat_body["ai_integrated"] is True
    assert chat_body["model"] == "sarvam-105b"
    assert chat_body["persisted_message"]["original_text"] == "Please check my refund status."
    assert chat_body["ai_message"]["sender_role"] == "ai"
    assert len(message_repo.messages) == 3


def test_customer_notifications_ownership(customer_env) -> None:
    client = customer_env["client"]
    c1 = customer_env["c1"]
    c2 = customer_env["c2"]
    t1 = customer_env["t1"]
    t2 = customer_env["t2"]
    notif_repo = customer_env["notif_repo"]

    n1 = notif_repo.seed(c1.id, "Refund approved for #SS-4812.")
    n2 = notif_repo.seed(c2.id, "Another user notification.")

    list_res = client.get("/api/v1/customer/notifications", headers=t1)
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["id"] == n1.id

    # Cannot mark another user's notification as read
    assert (
        client.patch(
            f"/api/v1/customer/notifications/{n2.id}/read", headers=t1
        ).status_code
        == 403
    )

    read_res = client.patch(
        f"/api/v1/customer/notifications/{n1.id}/read", headers=t1
    )
    assert read_res.status_code == 200
    assert read_res.json()["is_read"] is True


def test_ticket_creation_generates_customer_notification(customer_env) -> None:
    client = customer_env["client"]
    t1 = customer_env["t1"]
    t2 = customer_env["t2"]

    create_res = client.post(
        "/api/v1/customer/tickets",
        headers=t1,
        json={
            "title": "Order delayed",
            "description": "My package has not arrived yet.",
            "category": "delivery",
        },
    )
    assert create_res.status_code == 201
    ticket_code = create_res.json()["ticket_code"]

    # Customer 1 sees the unread notification; Customer 2 does not
    c1_notifs = client.get("/api/v1/customer/notifications", headers=t1)
    assert c1_notifs.status_code == 200
    items = c1_notifs.json()
    assert len(items) == 1
    assert ticket_code in items[0]["message"]
    assert items[0]["notification_type"] == "ticket_created"
    assert items[0]["is_read"] is False

    c2_notifs = client.get("/api/v1/customer/notifications", headers=t2)
    assert c2_notifs.status_code == 200
    assert c2_notifs.json() == []

    # Mark as read
    mark_res = client.patch(
        f"/api/v1/customer/notifications/{items[0]['id']}/read",
        headers=t1,
    )
    assert mark_res.status_code == 200
    assert mark_res.json()["is_read"] is True
