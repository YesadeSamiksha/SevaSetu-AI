import base64
import json

import httpx2
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services.ai.chat import ChatService
from app.services.ai.client import SarvamClient
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import (
    SarvamBadRequestError,
    SarvamDisabledError,
    SarvamProviderError,
    SarvamRateLimitError,
)
from app.services.ai.schemas import ChatMessageInput
from app.services.ai.speech import SpeechService
from app.services.ai.translation import TranslationService


@pytest.mark.asyncio
async def test_cached_translation_avoids_repeated_sarvam_calls(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(
            200,
            json={"translated_text": "नमस्ते", "source_language_code": "en-IN"},
        )

    control = SarvamControlService()
    client = SarvamClient(
        api_key="test-key",
        transport=httpx2.MockTransport(handler),
    )
    svc = TranslationService(client=client, control=control)

    first = await svc.translate("Hello", target_language="hi", source_language="en")
    second = await svc.translate("Hello", target_language="hi", source_language="en")

    assert first.translated_text == "नमस्ते"
    assert second.translated_text == "नमस्ते"
    assert calls == 1
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_english_to_english_translation_skips_sarvam(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(200, json={"translated_text": "Hello"})

    svc = TranslationService(
        client=SarvamClient(api_key="test-key", transport=httpx2.MockTransport(handler)),
        control=SarvamControlService(),
    )
    res = await svc.translate("Hello", target_language="en", source_language="en")
    assert res.translated_text == "Hello"
    assert calls == 0
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_tts_cache_reused_and_isolated_per_user(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        audio = base64.b64encode(f"RIFF-AUDIO-{calls}".encode("utf-8")).decode("ascii")
        return httpx2.Response(200, json={"audios": [audio]})

    control = SarvamControlService()
    svc = SpeechService(
        client=SarvamClient(api_key="test-key", transport=httpx2.MockTransport(handler)),
        control=control,
    )

    r1 = await svc.speak("Order status", language_code="en", user_id="cust-1")
    r2 = await svc.speak("Order status", language_code="en", user_id="cust-1")
    assert r1.audio_bytes == r2.audio_bytes
    assert calls == 1

    # Different user cannot read cust-1's cached private TTS audio
    r3 = await svc.speak("Order status", language_code="en", user_id="cust-2")
    assert calls == 2
    assert r3.audio_bytes != r1.audio_bytes
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_empty_audio_rejected_before_sarvam(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(200, json={"transcript": "should not happen"})

    svc = SpeechService(
        client=SarvamClient(api_key="test-key", transport=httpx2.MockTransport(handler)),
        control=SarvamControlService(),
    )
    with pytest.raises(SarvamBadRequestError):
        await svc.transcribe(b"", "empty.webm", "audio/webm", "hi")
    assert calls == 0
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_billable_chat_does_not_retry_on_provider_error(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(502, json={"error": {"message": "Upstream error"}})

    svc = ChatService(
        client=SarvamClient(
            api_key="test-key",
            max_retries=2,
            transport=httpx2.MockTransport(handler),
        ),
        control=SarvamControlService(),
    )
    with pytest.raises(SarvamProviderError):
        await svc.generate_reply("system", [ChatMessageInput(role="user", content="hi")])
    assert calls == 1
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_rate_limit_blocks_excessive_requests(monkeypatch):
    monkeypatch.setenv("SARVAM_CHAT_RATE_LIMIT", "2")
    monkeypatch.setenv("SARVAM_RATE_LIMIT_WINDOW_SECONDS", "60")
    get_settings.cache_clear()

    control = SarvamControlService()
    await control.check_rate_limit(user_id="u1", operation="chat")
    await control.check_rate_limit(user_id="u1", operation="chat")
    with pytest.raises(SarvamRateLimitError):
        await control.check_rate_limit(user_id="u1", operation="chat")

    # Separate user is unaffected
    await control.check_rate_limit(user_id="u2", operation="chat")
    get_settings.cache_clear()


def test_disabled_operation_raises_without_fake_output(monkeypatch):
    monkeypatch.setenv("SARVAM_ENABLED", "false")
    get_settings.cache_clear()

    control = SarvamControlService()
    with pytest.raises(SarvamDisabledError):
        control.ensure_operation_enabled("chat")

    monkeypatch.setenv("SARVAM_ENABLED", "true")
    monkeypatch.setenv("SARVAM_TTS_ENABLED", "false")
    get_settings.cache_clear()
    with pytest.raises(SarvamDisabledError):
        control.ensure_operation_enabled("tts")
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_chat_bounds_history_and_truncates_long_input(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.setenv("SARVAM_CHAT_MAX_HISTORY", "2")
    monkeypatch.setenv("SARVAM_CHAT_MAX_INPUT_CHARS", "10")
    get_settings.cache_clear()

    captured_payload = {}

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal captured_payload
        captured_payload = json.loads(request.content.decode("utf-8"))
        return httpx2.Response(
            200,
            json={
                "model": "sarvam-105b",
                "choices": [{"message": {"content": "ok"}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 12, "completion_tokens": 3},
            },
        )

    svc = ChatService(
        client=SarvamClient(api_key="test-key", transport=httpx2.MockTransport(handler)),
        control=SarvamControlService(),
    )
    history = [
        ChatMessageInput(role="user", content="123456789012345"),
        ChatMessageInput(role="assistant", content="abcdefghijklmno"),
        ChatMessageInput(role="user", content="zzzzzzzzzzzzzzz"),
    ]
    res = await svc.generate_reply("sys", history)
    assert res.input_tokens == 12
    assert res.output_tokens == 3
    # 1 system + 2 bounded history messages
    assert len(captured_payload["messages"]) == 3
    assert len(captured_payload["messages"][1]["content"]) == 10
    assert len(captured_payload["messages"][2]["content"]) == 10
    get_settings.cache_clear()


def test_ops_usage_endpoint_requires_token(monkeypatch):
    monkeypatch.setenv("SARVAM_OPS_TOKEN", "ops-secret-token")
    get_settings.cache_clear()
    client = TestClient(app)

    r_unauth = client.get("/api/v1/ops/sarvam-usage")
    assert r_unauth.status_code == 403

    r_ok = client.get(
        "/api/v1/ops/sarvam-usage",
        headers={"X-Sarvam-Ops-Token": "ops-secret-token"},
    )
    assert r_ok.status_code == 200
    body = r_ok.json()
    assert "operations" in body
    assert "total_requests" in body
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_global_and_per_user_daily_budgets(monkeypatch):
    monkeypatch.setenv("SARVAM_DAILY_GLOBAL_BUDGET", "3")
    monkeypatch.setenv("SARVAM_DAILY_USER_BUDGET", "2")
    monkeypatch.setenv("SARVAM_CHAT_RATE_LIMIT", "100")
    get_settings.cache_clear()

    control = SarvamControlService()
    # User A uses 2 (hits per-user daily budget of 2)
    await control.check_rate_limit(user_id="user-a", operation="chat")
    await control.check_rate_limit(user_id="user-a", operation="chat")
    with pytest.raises(SarvamRateLimitError):
        await control.check_rate_limit(user_id="user-a", operation="chat")

    # User B can use 1 (global count becomes 3 == global budget)
    await control.check_rate_limit(user_id="user-b", operation="chat")
    # Next request from User B hits global daily budget of 3
    with pytest.raises(SarvamRateLimitError):
        await control.check_rate_limit(user_id="user-b", operation="chat")
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_concurrent_requests_respect_daily_budget(monkeypatch):
    import asyncio

    monkeypatch.setenv("SARVAM_DAILY_GLOBAL_BUDGET", "3")
    monkeypatch.setenv("SARVAM_DAILY_USER_BUDGET", "10")
    monkeypatch.setenv("SARVAM_CHAT_RATE_LIMIT", "100")
    get_settings.cache_clear()

    control = SarvamControlService()

    async def attempt(i: int) -> bool:
        try:
            await control.check_rate_limit(user_id=f"u-{i}", operation="chat")
            return True
        except SarvamRateLimitError:
            return False

    outcomes = await asyncio.gather(*(attempt(i) for i in range(6)))
    assert sum(1 for ok in outcomes if ok) == 3
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_triage_caching_rate_limit_and_disabled_behavior(monkeypatch):
    from app.services.ai.triage import classify_complaint

    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.setenv("SARVAM_TRIAGE_RATE_LIMIT", "1")
    monkeypatch.setenv("SARVAM_CHAT_RATE_LIMIT", "50")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        return httpx2.Response(
            200,
            json={
                "model": "sarvam-105b",
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "category": "billing",
                                    "department": "billing",
                                    "priority": "high",
                                    "required_skills": ["billing"],
                                    "required_qualifications": [],
                                    "summary": "Double charge on invoice",
                                    "confidence_score": 0.92,
                                }
                            )
                        },
                        "finish_reason": "stop",
                    }
                ],
            },
        )

    control = SarvamControlService()
    chat_svc = ChatService(
        client=SarvamClient(api_key="test-key", transport=httpx2.MockTransport(handler)),
        control=control,
    )

    # First call hits Sarvam
    r1 = await classify_complaint(
        title="Double charge",
        description="Charged twice for order 123",
        chat_service=chat_svc,
        control=control,
        user_id="cust-triage-1",
    )
    # Identical second call hits triage cache (0 extra Sarvam calls)
    r2 = await classify_complaint(
        title="Double charge",
        description="Charged twice for order 123",
        chat_service=chat_svc,
        control=control,
        user_id="cust-triage-1",
    )
    assert r1.category == "billing"
    assert r2.category == "billing"
    assert calls == 1

    # Distinct input for same user hits triage rate limit (limit=1) -> safe honest fallback
    r3 = await classify_complaint(
        title="App login error",
        description="Cannot login to mobile app",
        chat_service=chat_svc,
        control=control,
        user_id="cust-triage-1",
    )
    assert calls == 1
    assert r3.category == "general"
    assert r3.required_skills == []
    assert r3.classification_source == "fallback"

    # Disabled triage also avoids inventing wrong categories
    monkeypatch.setenv("SARVAM_TRIAGE_ENABLED", "false")
    get_settings.cache_clear()
    r4 = await classify_complaint(
        title="Refund missing",
        description="Refund not received",
        chat_service=chat_svc,
        control=control,
        user_id="cust-triage-2",
    )
    assert calls == 1
    assert r4.category == "general"
    assert r4.required_skills == []
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_translation_batching_reduces_provider_calls(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    get_settings.cache_clear()

    calls = 0

    def handler(request: httpx2.Request) -> httpx2.Response:
        nonlocal calls
        calls += 1
        body = json.loads(request.content.decode("utf-8"))
        lines = body["input"].split("\n")
        return httpx2.Response(
            200,
            json={
                "translated_text": "\n".join(f"HI:{ln}" for ln in lines),
                "source_language_code": "en-IN",
            },
        )

    control = SarvamControlService()
    svc = TranslationService(
        client=SarvamClient(api_key="test-key", transport=httpx2.MockTransport(handler)),
        control=control,
    )
    items = {f"k{i}": f"Label number {i}" for i in range(20)}
    translated, partial = await svc.translate_batch(items, target_language="hi")

    assert partial is False
    assert len(translated) == 20
    assert translated["k0"] == "HI:Label number 0"
    assert calls == 1  # 20 strings packed into 1 batch call

    # Second call is 100% cached -> 0 provider calls
    translated2, partial2 = await svc.translate_batch(items, target_language="hi")
    assert partial2 is False
    assert translated2["k19"] == "HI:Label number 19"
    assert calls == 1
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_duplicate_ticket_submission_idempotency(monkeypatch):
    control = SarvamControlService()
    key = "double charge|charged twice|billing|"
    assert (
        await control.check_and_record_idempotency(
            user_id="cust-1", scope="ticket_create", key_material=key
        )
        is None
    )
    await control.save_idempotency(
        user_id="cust-1",
        scope="ticket_create",
        key_material=key,
        resource_id="ticket-abc",
    )
    hit = await control.check_and_record_idempotency(
        user_id="cust-1", scope="ticket_create", key_material=key
    )
    assert hit is not None


def test_ops_usage_endpoint_returns_503_when_unconfigured(monkeypatch):
    monkeypatch.setenv("SARVAM_OPS_TOKEN", "")
    get_settings.cache_clear()
    client = TestClient(app)
    r = client.get("/api/v1/ops/sarvam-usage", headers={"X-Sarvam-Ops-Token": "any"})
    assert r.status_code == 503
    get_settings.cache_clear()


def test_widget_chat_per_ip_rate_limit_and_oversized_audio(monkeypatch):
    monkeypatch.setenv("SARVAM_WIDGET_IP_RATE_LIMIT", "1")
    monkeypatch.setenv("SARVAM_RATE_LIMIT_WINDOW_SECONDS", "60")
    get_settings.cache_clear()

    from app.api.dependencies.ai import get_sarvam_control_service

    shared_control = SarvamControlService()
    app.dependency_overrides[get_sarvam_control_service] = lambda: shared_control
    client = TestClient(app)

    try:
        # First voice request exceeds 10 MB -> 413 before reaching Sarvam
        big_audio = b"x" * (10 * 1024 * 1024 + 1)
        r_big = client.post(
            "/api/v1/widget/voice/transcribe",
            files={"file": ("big.webm", big_audio, "audio/webm")},
            headers={"X-Forwarded-For": "203.0.113.50"},
        )
        assert r_big.status_code == 413

        # Second request from same IP hits per-IP rate limit (limit=1) -> 429
        r_limit = client.post(
            "/api/v1/widget/voice/transcribe",
            files={"file": ("small.webm", b"", "audio/webm")},
            headers={"X-Forwarded-For": "203.0.113.50"},
        )
        assert r_limit.status_code == 429
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()
