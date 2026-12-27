import logging
import time

from app.core.config import get_settings
from app.services.ai.client import SarvamClient
from app.services.ai.control import SarvamControlService, SarvamOperation
from app.services.ai.exceptions import SarvamProviderError
from app.services.ai.schemas import ChatMessageInput, SarvamChatResult

logger = logging.getLogger(__name__)


class ChatService:
    """Chat completion service using Sarvam V2 Chat Completions (`sarvam-105b`)."""

    def __init__(
        self,
        client: SarvamClient | None = None,
        max_history: int | None = None,
        control: SarvamControlService | None = None,
    ) -> None:
        settings = get_settings()
        self._client = client or SarvamClient()
        self._model = settings.sarvam_chat_model
        self._max_history = (
            max_history if max_history is not None else settings.sarvam_chat_max_history
        )
        self._max_input_chars = settings.sarvam_chat_max_input_chars
        self._default_max_tokens = settings.sarvam_chat_max_tokens
        self._control = control or SarvamControlService()

    async def generate_reply(
        self,
        system_prompt: str,
        history: list[ChatMessageInput],
        temperature: float = 0.2,
        max_tokens: int | None = None,
        operation: SarvamOperation = "chat",
    ) -> SarvamChatResult:
        """Generate a bounded contextual reply via POST /v2/chat/completions."""
        self._control.ensure_operation_enabled(operation)

        bounded_history = history[-self._max_history :]
        messages = [{"role": "system", "content": system_prompt}] + [
            {
                "role": m.role,
                "content": m.content[: self._max_input_chars],
            }
            for m in bounded_history
        ]

        payload = {
            "model": self._model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens or self._default_max_tokens,
        }
        started = time.perf_counter()
        try:
            data = await self._client.post_json(
                "/v2/chat/completions",
                payload,
                allow_status_retries=False,
            )
        except Exception:
            await self._control.record_usage(
                operation=operation,
                model=self._model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
            )
            raise

        choices = data.get("choices") or []
        if not choices or not isinstance(choices, list):
            logger.error(
                "sarvam_error stage=response_parsing model=%s reason=empty_choices",
                self._model,
            )
            await self._control.record_usage(
                operation=operation,
                model=self._model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
            )
            raise SarvamProviderError("Sarvam AI returned an empty completion.")

        first = choices[0]
        message = first.get("message") or {}
        finish_reason = first.get("finish_reason")
        content = str(message.get("content") or "").strip()
        usage = data.get("usage") or {}
        input_tokens = usage.get("prompt_tokens")
        output_tokens = usage.get("completion_tokens")

        if not content:
            logger.error(
                "sarvam_error stage=response_parsing model=%s finish_reason=%s reason=empty_content",
                self._model,
                finish_reason,
            )
            await self._control.record_usage(
                operation=operation,
                model=self._model,
                duration_ms=(time.perf_counter() - started) * 1000,
                status="error",
                cache_hit=False,
                retry_count=self._client.last_retry_count,
                input_tokens=int(input_tokens) if input_tokens is not None else None,
                output_tokens=int(output_tokens) if output_tokens is not None else None,
            )
            raise SarvamProviderError("Sarvam AI returned empty message content.")

        await self._control.record_usage(
            operation="chat",
            model=str(data.get("model") or self._model),
            duration_ms=(time.perf_counter() - started) * 1000,
            status="success",
            cache_hit=False,
            retry_count=self._client.last_retry_count,
            input_tokens=int(input_tokens) if input_tokens is not None else None,
            output_tokens=int(output_tokens) if output_tokens is not None else None,
        )

        return SarvamChatResult(
            content=content,
            model=str(data.get("model") or self._model),
            finish_reason=finish_reason,
            input_tokens=int(input_tokens) if input_tokens is not None else None,
            output_tokens=int(output_tokens) if output_tokens is not None else None,
        )
