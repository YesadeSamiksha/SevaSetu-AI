import base64
import json

import httpx2
import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.dependencies.ai import (
    get_chat_service,
    get_speech_service,
    get_translation_service,
)
from app.api.dependencies.auth import get_user_repository
from app.api.dependencies.repositories import (
    get_internal_note_repository,
    get_message_repository,
    get_ticket_repository,
)
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.serialization import utc_now
from app.main import app
from app.models.internal_note import InternalNoteDocument
from app.models.message import MessageCreate, MessageDocument
from app.models.ticket import TicketDocument, TicketPriority, TicketStatus
from app.models.user import UserInDB, UserPublic, UserRole
from app.services.ai.chat import ChatService
from app.services.ai.client import SarvamClient
from app.services.ai.exceptions import (
    SarvamAuthError,
    SarvamBadRequestError,
    SarvamConfigurationError,
    SarvamInsufficientCreditsError,
    SarvamProviderError,
    SarvamRateLimitError,
    SarvamTimeoutError,
)
from app.services.ai.schemas import ChatMessageInput
from app.services.ai.speech import SpeechService
from app.services.ai.tools import AIToolRegistry
from app.services.ai.translation import TranslationService


@pytest.mark.asyncio
async def test_sarvam_client_missing_key_and_error_mapping() -> None:
    unconfigured = SarvamClient(api_key="")
    with pytest.raises(SarvamConfigurationError):
        unconfigured.ensure_configured()

    calls = 0

    def handler_401(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(401, json={"error": "unauthorized"})

    client_401 = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=2,
        transport=httpx2.MockTransport(handler_401),
    )
    with pytest.raises(SarvamAuthError):
        await client_401.post_json("/v2/chat/completions", {"model": "sarvam-105b"})
    assert calls == 1  # Never retry authentication errors

    def handler_402(_: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(402, json={"error": "insufficient_credits"})

    client_402 = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=0,
        transport=httpx2.MockTransport(handler_402),
    )
    with pytest.raises(SarvamInsufficientCreditsError):
        await client_402.post_json("/v2/chat/completions", {"model": "sarvam-105b"})

    def handler_429(_: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(429, json={"error": "rate_limit"})

    client_429 = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=1,
        transport=httpx2.MockTransport(handler_429),
    )
    with pytest.raises(SarvamRateLimitError):
        await client_429.post_json("/v2/chat/completions", {"model": "sarvam-105b"})

    def handler_timeout(req: httpx2.Request) -> httpx2.Response:
        raise httpx2.ReadTimeout("timed out", request=req)

    client_timeout = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=0,
        transport=httpx2.MockTransport(handler_timeout),
    )
    with pytest.raises(SarvamTimeoutError):
        await client_timeout.post_json("/v2/chat/completions", {"model": "sarvam-105b"})

    # 400 Bad Request -> SarvamBadRequestError (not retried)
    calls_400 = 0

    def handler_400(_: httpx2.Request) -> httpx2.Response:
        nonlocal calls_400
        calls_400 += 1
        return httpx2.Response(400, json={"error": {"code": "bad_request", "message": "Invalid"}})

    client_400 = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=2,
        transport=httpx2.MockTransport(handler_400),
    )
    with pytest.raises(SarvamBadRequestError):
        await client_400.post_json("/v2/chat/completions", {"model": "sarvam-105b"})
    assert calls_400 == 1

    # 503 Provider Outage -> SarvamProviderError
    client_503 = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=0,
        transport=httpx2.MockTransport(lambda _: httpx2.Response(503, json={"error": "down"})),
    )
    with pytest.raises(SarvamProviderError):
        await client_503.post_json("/v2/chat/completions", {"model": "sarvam-105b"})

    # Malformed JSON -> SarvamProviderError
    client_bad_json = SarvamClient(
        api_key="sk_test_dummy",
        max_retries=0,
        transport=httpx2.MockTransport(lambda _: httpx2.Response(200, text="<html>not json</html>")),
    )
    with pytest.raises(SarvamProviderError):
        await client_bad_json.post_json("/v2/chat/completions", {"model": "sarvam-105b"})


@pytest.mark.asyncio
async def test_chat_and_translation_services() -> None:
    def chat_handler(request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content.decode("utf-8"))
        assert request.url.path == "/v2/chat/completions"
        assert body["model"] == "sarvam-105b"
        assert body["max_tokens"] >= 1500
        assert len(body["messages"]) <= 4  # system + bounded history
        return httpx2.Response(
            200,
            json={
                "model": "sarvam-105b",
                "choices": [
                    {
                        "message": {"content": "Please allow us to verify your order."},
                        "finish_reason": "stop",
                    }
                ],
            },
        )

    chat = ChatService(
        client=SarvamClient(
            api_key="sk_test_dummy",
            transport=httpx2.MockTransport(chat_handler),
        ),
        max_history=3,
    )
    reply = await chat.generate_reply(
        "System",
        [ChatMessageInput(role="user", content=f"msg-{i}") for i in range(6)],
    )
    assert reply.model == "sarvam-105b"
    assert "verify" in reply.content

    def translate_handler(request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content.decode("utf-8"))
        assert request.url.path == "/translate"
        assert body["model"] == "mayura:v1"
        assert body["target_language_code"] == "mr-IN"
        return httpx2.Response(
            200,
            json={
                "translated_text": "तुमची तक्रार नोंदवली आहे.",
                "source_language_code": "en-IN",
            },
        )

    translator = TranslationService(
        client=SarvamClient(
            api_key="sk_test_dummy",
            transport=httpx2.MockTransport(translate_handler),
        )
    )
    tr = await translator.translate("Your complaint is logged.", target_language="mr")
    assert tr.original_text == "Your complaint is logged."
    assert tr.translated_text == "तुमची तक्रार नोंदवली आहे."

    with pytest.raises(SarvamBadRequestError):
        await translator.translate("Hello", target_language="xx-UNKNOWN")


@pytest.mark.asyncio
async def test_speech_transcribe_and_speak_services() -> None:
    def stt_handler(request: httpx2.Request) -> httpx2.Response:
        assert request.url.path == "/speech-to-text"
        return httpx2.Response(
            200,
            json={"transcript": "मेरा ऑर्डर कहाँ है", "language_code": "hi-IN"},
        )

    stt_service = SpeechService(
        client=SarvamClient(
            api_key="sk_test_dummy",
            transport=httpx2.MockTransport(stt_handler),
        )
    )
    stt_res = await stt_service.transcribe(
        audio_bytes=b"RIFF....WAVEfmt ",
        filename="voice.wav",
        content_type="audio/wav",
        language_code="hi",
    )
    assert stt_res.transcript == "मेरा ऑर्डर कहाँ है"
    assert stt_res.detected_language == "hi-IN"

    with pytest.raises(SarvamBadRequestError):
        await stt_service.transcribe(b"abc", "bad.exe", "application/octet-stream")

    sample_wav = b"RIFFDATA"
    encoded_wav = base64.b64encode(sample_wav).decode("ascii")

    def tts_handler(request: httpx2.Request) -> httpx2.Response:
        body = json.loads(request.content.decode("utf-8"))
        assert request.url.path == "/text-to-speech"
        assert body["model"] == "bulbul:v4-flash"
        return httpx2.Response(200, json={"request_id": "req-1", "audios": [encoded_wav]})

    tts_service = SpeechService(
        client=SarvamClient(
            api_key="sk_test_dummy",
            transport=httpx2.MockTransport(tts_handler),
        )
    )
    tts_res = await tts_service.speak("Hello Aarav", language_code="en")
    assert tts_res.audio_bytes == sample_wav
    assert tts_res.content_type == "audio/wav"


@pytest.mark.asyncio
async def test_ai_tool_registry_validation_and_ownership() -> None:
    registry = AIToolRegistry()
    now = utc_now()
    cust1_id = str(ObjectId())
    cust2_id = str(ObjectId())
    cust1 = UserPublic(
        id=cust1_id,
        full_name="Aarav",
        email="aarav@example.com",
        role=UserRole.CUSTOMER,
        preferred_language="en",
        is_active=True,
        created_at=now,
        updated_at=now,
    )

    with pytest.raises(SarvamBadRequestError):
        await registry.execute("drop_database", {}, cust1)

    with pytest.raises(SarvamBadRequestError):
        await registry.execute(
            "get_customer_orders",
            {"customer_id": cust1_id, "extra_field": "malicious"},
            cust1,
        )

    with pytest.raises(PermissionError):
        await registry.execute(
            "get_order_tracking",
            {"customer_id": cust2_id, "order_ref": "ORD-9102"},
            cust1,
        )

    res = await registry.execute(
        "get_order_tracking",
        {"customer_id": cust1_id, "order_ref": "ORD-9102"},
        cust1,
    )
    assert res.verified is False


def test_voice_endpoints_and_employee_copilot_isolation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-secret-key-for-unit-tests-32chars",
    )
    get_settings.cache_clear()

    now = utc_now()
    cust_id = str(ObjectId())
    emp_id = str(ObjectId())
    ticket_id = str(ObjectId())

    cust = UserInDB(
        id=cust_id,
        full_name="Aarav Mehta",
        email="aarav@example.com",
        password_hash=hash_password("Pass1234"),
        role=UserRole.CUSTOMER,
        preferred_language="hi",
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
    ticket = TicketDocument(
        id=ticket_id,
        ticket_code="#SS-7701",
        customer_id=cust_id,
        assigned_employee_id=emp_id,
        title="Billing issue",
        description="Double charge",
        detected_language="hi",
        category="billing",
        priority=TicketPriority.URGENT,
        status=TicketStatus.IN_PROGRESS,
        sla_deadline=now,
        created_at=now,
        updated_at=now,
    )

    class _Users:
        async def get_by_id(self, uid: str):
            return {cust_id: cust, emp_id: emp}.get(uid)

    class _Tickets:
        async def get_by_id(self, tid: str):
            return ticket if tid == ticket_id else None

    class _Messages:
        def __init__(self) -> None:
            self.items = [
                MessageDocument(
                    id=str(ObjectId()),
                    ticket_id=ticket_id,
                    sender_role="customer",
                    sender_id=cust_id,
                    original_text="Order charged twice",
                    language="hi",
                    channel="chat",
                    created_at=now,
                )
            ]

        async def list_by_ticket(self, tid: str, limit: int = 100):
            return self.items if tid == ticket_id else []

        async def create(self, payload: MessageCreate):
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

    class _Notes:
        async def list_by_ticket(self, tid: str, limit: int = 100):
            return [
                InternalNoteDocument(
                    id=str(ObjectId()),
                    ticket_id=ticket_id,
                    author_id=emp_id,
                    author_name="Priya Sharma",
                    note_text="CONFIDENTIAL: Gateway #TX-99 verified",
                    created_at=now,
                )
            ]

    def copilot_handler(_: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(
            200,
            json={
                "model": "sarvam-105b",
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "summary": "Billing double charge verified.",
                                    "suggested_response": "Refund initiated.",
                                    "suggested_next_actions": ["Confirm refund ID"],
                                }
                            )
                        }
                    }
                ],
            },
        )

    def stt_handler(_: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(
            200, json={"transcript": "Voice complaint", "language_code": "en-IN"}
        )

    def tts_handler(_: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(
            200,
            json={
                "request_id": "r1",
                "audios": [base64.b64encode(b"RIFFWAV").decode("ascii")],
            },
        )

    app.dependency_overrides[get_user_repository] = lambda: _Users()
    app.dependency_overrides[get_ticket_repository] = lambda: _Tickets()
    app.dependency_overrides[get_message_repository] = lambda: _Messages()
    app.dependency_overrides[get_internal_note_repository] = lambda: _Notes()
    app.dependency_overrides[get_chat_service] = lambda: ChatService(
        client=SarvamClient(
            api_key="sk_test_dummy",
            transport=httpx2.MockTransport(copilot_handler),
        )
    )
    app.dependency_overrides[get_translation_service] = lambda: TranslationService(
        client=SarvamClient(api_key="sk_test_dummy")
    )
    app.dependency_overrides[get_speech_service] = lambda: SpeechService(
        client=SarvamClient(
            api_key="sk_test_dummy",
            transport=httpx2.MockTransport(
                lambda r: stt_handler(r)
                if r.url.path == "/speech-to-text"
                else tts_handler(r)
            ),
        )
    )

    t_cust = {"Authorization": f"Bearer {create_access_token(cust_id, 'customer')[0]}"}
    t_emp = {"Authorization": f"Bearer {create_access_token(emp_id, 'employee')[0]}"}

    with TestClient(app) as client:
        # Customer voice endpoints
        transcribe_res = client.post(
            "/api/v1/customer/voice/transcribe",
            headers=t_cust,
            files={"file": ("voice.wav", b"RIFFDATA", "audio/wav")},
        )
        assert transcribe_res.status_code == 200
        assert transcribe_res.json()["transcript"] == "Voice complaint"

        speak_res = client.post(
            "/api/v1/customer/voice/speak",
            headers=t_cust,
            json={"text": "Hello Aarav", "language_code": "en"},
        )
        assert speak_res.status_code == 200
        assert speak_res.content == b"RIFFWAV"

        # Customer cannot access employee copilot
        assert (
            client.get(
                f"/api/v1/employee/tickets/{ticket_id}/ai-context?include_suggestions=true",
                headers=t_cust,
            ).status_code
            == 403
        )

        # Employee copilot sees internal notes & suggestions
        emp_res = client.get(
            f"/api/v1/employee/tickets/{ticket_id}/ai-context?include_suggestions=true",
            headers=t_emp,
        )
        assert emp_res.status_code == 200
        assert emp_res.json()["ai_integrated"] is True
        assert (
            emp_res.json()["copilot_suggestion"]["summary"]
            == "Billing double charge verified."
        )
        assert "CONFIDENTIAL" in emp_res.json()["internal_notes"][0]["note_text"]

        # Customer messages endpoint never leaks internal notes
        cust_msgs = client.get(
            f"/api/v1/customer/tickets/{ticket_id}/messages", headers=t_cust
        ).json()
        assert all("CONFIDENTIAL" not in m["original_text"] for m in cust_msgs)

    app.dependency_overrides.clear()
    get_settings.cache_clear()
