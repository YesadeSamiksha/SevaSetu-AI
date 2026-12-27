import json
from datetime import timedelta

import httpx2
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
from app.models.message import MessageChannel, MessageCreate, MessageDocument, SenderRole
from app.models.notification import NotificationCreate, NotificationDocument


async def _make_notification(payload: NotificationCreate) -> NotificationDocument:
    return NotificationDocument(
        id=str(ObjectId()),
        user_id=payload.user_id,
        message=payload.message,
        notification_type=payload.notification_type,
        is_read=payload.is_read,
        created_at=utc_now(),
    )
from app.models.ticket import TicketCreate, TicketDocument, TicketPriority, TicketStatus
from app.models.user import UserInDB, UserRole
from app.services.ai.chat import ChatService
from app.services.ai.client import SarvamClient
from app.services.ai.translation import TranslationService


class _Users:
    def __init__(self, users: dict[str, UserInDB]) -> None:
        self._users = users

    async def get_by_id(self, uid: str) -> UserInDB | None:
        return self._users.get(uid)


class _Tickets:
    def __init__(self) -> None:
        self.items: dict[str, TicketDocument] = {}

    async def create(self, payload: TicketCreate) -> TicketDocument:
        now = utc_now()
        tid = str(ObjectId())
        doc = TicketDocument(
            id=tid,
            ticket_code=payload.ticket_code,
            customer_id=payload.customer_id,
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
        self.items[tid] = doc
        return doc

    async def get_by_id(self, tid: str) -> TicketDocument | None:
        return self.items.get(tid)


class _Messages:
    def __init__(self) -> None:
        self.items: list[MessageDocument] = []

    async def list_by_ticket(self, tid: str, limit: int = 100) -> list[MessageDocument]:
        return [m for m in self.items if m.ticket_id == tid][:limit]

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


@pytest.fixture
def chat_7a_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("JWT_SECRET_KEY", "test-only-secret-key-for-unit-tests-32chars")
    get_settings.cache_clear()

    now = utc_now()
    c1_id, c2_id, emp_id = str(ObjectId()), str(ObjectId()), str(ObjectId())
    c1 = UserInDB(
        id=c1_id,
        full_name="Aarav Mehta",
        email="aarav@example.com",
        password_hash=hash_password("Pass1234"),
        role=UserRole.CUSTOMER,
        preferred_language="en",
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    c2 = UserInDB(
        id=c2_id,
        full_name="Kavita Nair",
        email="kavita@example.com",
        password_hash=hash_password("Pass1234"),
        role=UserRole.CUSTOMER,
        preferred_language="en",
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    emp = UserInDB(
        id=emp_id,
        full_name="Priya Sharma",
        email="priya@example.com",
        password_hash=hash_password("Pass1234"),
        role=UserRole.EMPLOYEE,
        preferred_language="en",
        is_active=True,
        created_at=now,
        updated_at=now,
    )

    tickets = _Tickets()
    messages = _Messages()
    ticket_id = str(ObjectId())
    tickets.items[ticket_id] = TicketDocument(
        id=ticket_id,
        ticket_code="#SS-7A01",
        customer_id=c1_id,
        order_ref="ORD-9102",
        title="Duplicate invoice charge",
        description="Charged twice",
        detected_language="en",
        category="billing",
        priority=TicketPriority.MEDIUM,
        status=TicketStatus.OPEN,
        sla_deadline=now + timedelta(hours=24),
        created_at=now,
        updated_at=now,
    )
    messages.items.append(
        MessageDocument(
            id=str(ObjectId()),
            ticket_id=ticket_id,
            sender_role=SenderRole.CUSTOMER,
            sender_id=c1_id,
            original_text="Earlier I mentioned order ORD-9102.",
            language="en",
            channel=MessageChannel.CHAT,
            created_at=now,
        )
    )

    notifications_list: list[NotificationDocument] = []

    async def _create_notification(
        payload: NotificationCreate,
    ) -> NotificationDocument:
        doc = await _make_notification(payload)
        notifications_list.append(doc)
        return doc

    app.dependency_overrides[get_user_repository] = lambda: _Users(
        {c1_id: c1, c2_id: c2, emp_id: emp}
    )
    app.dependency_overrides[get_ticket_repository] = lambda: tickets
    app.dependency_overrides[get_message_repository] = lambda: messages
    app.dependency_overrides[get_notification_repository] = lambda: type(
        "_Notifications",
        (),
        {"create": staticmethod(_create_notification)},
    )()

    t_c1 = {"Authorization": f"Bearer {create_access_token(c1_id, 'customer')[0]}"}
    t_c2 = {"Authorization": f"Bearer {create_access_token(c2_id, 'customer')[0]}"}
    t_emp = {"Authorization": f"Bearer {create_access_token(emp_id, 'employee')[0]}"}

    with TestClient(app) as client:
        yield {
            "client": client,
            "c1_id": c1_id,
            "ticket_id": ticket_id,
            "messages": messages,
            "notifications": notifications_list,
            "t_c1": t_c1,
            "t_c2": t_c2,
            "t_emp": t_emp,
        }

    app.dependency_overrides.clear()
    get_settings.cache_clear()


def test_7a_success_history_and_auth_ownership(chat_7a_env) -> None:
    client = chat_7a_env["client"]
    ticket_id = chat_7a_env["ticket_id"]
    messages = chat_7a_env["messages"]
    captured_payload: dict = {}

    def sarvam_ok(req: httpx2.Request) -> httpx2.Response:
        nonlocal captured_payload
        captured_payload = json.loads(req.content.decode("utf-8"))
        assert req.headers["api-subscription-key"] == "sk_test_key"
        return httpx2.Response(
            200,
            json={
                "model": "sarvam-105b",
                "choices": [
                    {
                        "message": {
                            "content": "I see your ticket #SS-7A01 for ORD-9102. A specialist can verify the billing log."
                        },
                        "finish_reason": "stop",
                    }
                ],
            },
        )

    sarvam_client = SarvamClient(
        api_key="sk_test_key",
        transport=httpx2.MockTransport(sarvam_ok),
    )
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=sarvam_client)
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(client=sarvam_client)

    # Unauthenticated & non-customer blocked
    assert (
        client.post("/api/v1/customer/ai-chat", json={"message": "Hi"}).status_code
        == 401
    )
    assert (
        client.post(
            "/api/v1/customer/ai-chat",
            headers=chat_7a_env["t_emp"],
            json={"message": "Hi"},
        ).status_code
        == 403
    )
    # Ownership check on another customer's ticket
    assert (
        client.post(
            "/api/v1/customer/ai-chat",
            headers=chat_7a_env["t_c2"],
            json={"message": "Hi", "ticket_id": ticket_id},
        ).status_code
        == 403
    )

    res = client.post(
        "/api/v1/customer/ai-chat",
        headers=chat_7a_env["t_c1"],
        json={
            "message": "Please check the duplicate charge.",
            "ticket_id": ticket_id,
            "preferred_language": "en",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ai_integrated"] is True
    assert body["model"] == "sarvam-105b"
    assert "#SS-7A01" in captured_payload["messages"][0]["content"]
    assert captured_payload["messages"][1]["content"] == "Earlier I mentioned order ORD-9102."
    assert captured_payload["messages"][2]["content"] == "Please check the duplicate charge."
    assert len(messages.items) == 3  # 1 prior + 1 customer + 1 AI


def test_7a_missing_key_timeout_empty_and_no_duplicate_on_retry(chat_7a_env) -> None:
    client = chat_7a_env["client"]
    ticket_id = chat_7a_env["ticket_id"]
    messages = chat_7a_env["messages"]

    # Missing API key -> 503, customer message preserved
    no_key_client = SarvamClient(api_key="")
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=no_key_client)
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(client=no_key_client)

    res_503 = client.post(
        "/api/v1/customer/ai-chat",
        headers=chat_7a_env["t_c1"],
        json={"message": "Retryable question", "ticket_id": ticket_id},
    )
    assert res_503.status_code == 503
    assert len(messages.items) == 2  # preserved customer message

    # Retry same message after transient timeout -> should NOT duplicate customer message
    def sarvam_timeout(req: httpx2.Request) -> httpx2.Response:
        raise httpx2.ReadTimeout("timeout", request=req)

    timeout_client = SarvamClient(
        api_key="sk_test_key",
        max_retries=0,
        transport=httpx2.MockTransport(sarvam_timeout),
    )
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=timeout_client)
    res_504 = client.post(
        "/api/v1/customer/ai-chat",
        headers=chat_7a_env["t_c1"],
        json={"message": "Retryable question", "ticket_id": ticket_id},
    )
    assert res_504.status_code == 504
    assert len(messages.items) == 2  # still 2 (no duplicate!)

    # Empty model response -> 502
    empty_client = SarvamClient(
        api_key="sk_test_key",
        transport=httpx2.MockTransport(
            lambda _: httpx2.Response(200, json={"choices": [{"message": {"content": "   "}}]})
        ),
    )
    app.dependency_overrides[get_chat_service] = lambda: ChatService(client=empty_client)
    res_502 = client.post(
        "/api/v1/customer/ai-chat",
        headers=chat_7a_env["t_c1"],
        json={"message": "Retryable question", "ticket_id": ticket_id},
    )
    assert res_502.status_code == 502
    assert len(messages.items) == 2


def test_7a_new_ticket_creates_notification_and_followup_does_not_duplicate(
    chat_7a_env,
) -> None:
    client = chat_7a_env["client"]
    notifications = chat_7a_env["notifications"]
    c1_id = chat_7a_env["c1_id"]

    def sarvam_ok(_req: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(
            200,
            json={
                "model": "sarvam-105b",
                "choices": [
                    {
                        "message": {"content": "I have opened a ticket for you."},
                        "finish_reason": "stop",
                    }
                ],
            },
        )

    sarvam_client = SarvamClient(
        api_key="sk_test_key",
        transport=httpx2.MockTransport(sarvam_ok),
    )
    app.dependency_overrides[get_chat_service] = lambda: ChatService(
        client=sarvam_client
    )
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(
        client=sarvam_client
    )

    # First message without ticket_id -> creates new ticket and 1 notification
    res1 = client.post(
        "/api/v1/customer/ai-chat",
        headers=chat_7a_env["t_c1"],
        json={"message": "Need help with my order", "preferred_language": "en"},
    )
    assert res1.status_code == 200
    new_ticket_id = res1.json()["ticket_id"]
    assert len(notifications) == 1
    assert notifications[0].user_id == c1_id
    assert notifications[0].notification_type == "ticket_created"

    # Follow-up message on the same ticket_id -> must NOT create a duplicate notification
    res2 = client.post(
        "/api/v1/customer/ai-chat",
        headers=chat_7a_env["t_c1"],
        json={
            "message": "Any update?",
            "ticket_id": new_ticket_id,
            "preferred_language": "en",
        },
    )
    assert res2.status_code == 200
    assert len(notifications) == 1
