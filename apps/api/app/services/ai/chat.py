import logging

from app.core.config import get_settings
from app.services.ai.client import SarvamClient
from app.services.ai.exceptions import SarvamProviderError
from app.services.ai.schemas import ChatMessageInput, SarvamChatResult

logger = logging.getLogger(__name__)


class ChatService:
    """Chat completion service using Sarvam V2 Chat Completions (`sarvam-105b`)."""

    def __init__(
        self,
        client: SarvamClient | None = None,
        max_history: int = 10,
    ) -> None:
        self._client = client or SarvamClient()
        self._model = get_settings().sarvam_chat_model
        self._max_history = max_history

    async def generate_reply(
        self,
        system_prompt: str,
        history: list[ChatMessageInput],
        temperature: float = 0.2,
        max_tokens: int = 1500,
    ) -> SarvamChatResult:
        """Generate a bounded contextual reply via POST /v2/chat/completions."""
        bounded_history = history[-self._max_history :]
        messages = [{"role": "system", "content": system_prompt}] + [
            {"role": m.role, "content": m.content} for m in bounded_history
        ]

        payload = {
            "model": self._model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        data = await self._client.post_json("/v2/chat/completions", payload)

        choices = data.get("choices") or []
        if not choices or not isinstance(choices, list):
            logger.error(
                "sarvam_error stage=response_parsing model=%s reason=empty_choices",
                self._model,
            )
            raise SarvamProviderError("Sarvam AI returned an empty completion.")

        first = choices[0]
        message = first.get("message") or {}
        finish_reason = first.get("finish_reason")
        content = str(message.get("content") or "").strip()
        if not content:
            logger.error(
                "sarvam_error stage=response_parsing model=%s finish_reason=%s reason=empty_content",
                self._model,
                finish_reason,
            )
            raise SarvamProviderError("Sarvam AI returned empty message content.")

        return SarvamChatResult(
            content=content,
            model=str(data.get("model") or self._model),
            finish_reason=finish_reason,
        )
