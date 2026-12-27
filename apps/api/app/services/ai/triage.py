import json
import logging
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from app.models.ticket import TicketPriority
from app.services.ai.chat import ChatService
from app.services.ai.exceptions import SarvamServiceError
from app.services.ai.schemas import ChatMessageInput

logger = logging.getLogger(__name__)

AllowedCategory = Literal[
    "general",
    "delivery",
    "billing",
    "refund",
    "technical",
    "account",
]

_CLASSIFICATION_PROMPT = (
    "You are a customer support triage classifier for Seva Setu AI. "
    "Analyze the customer's complaint and respond ONLY with valid JSON containing:\n"
    '- "category": one of ["general", "delivery", "billing", "refund", "technical", "account"]\n'
    '- "priority": one of ["low", "medium", "high", "urgent"]\n'
    '- "required_skills": array of 1-3 short lowercase skill tags (e.g., ["billing", "refund"])\n'
    '- "summary": concise 1-sentence English summary (max 240 chars)\n'
    '- "confidence_score": float between 0.0 and 1.0\n'
    "Do not include markdown fences or extra commentary."
)


class TicketClassification(BaseModel):
    """Validated structured classification produced by Sarvam AI or fallback."""

    category: AllowedCategory = "general"
    priority: TicketPriority = TicketPriority.MEDIUM
    required_skills: list[str] = Field(default_factory=list)
    summary: str = Field(..., min_length=1, max_length=500)
    confidence_score: float = Field(default=0.0, ge=0.0, le=1.0)
    classification_source: Literal["sarvam", "fallback"] = "sarvam"


def _deterministic_fallback(
    title: str, description: str, preferred_category: str | None = None
) -> TicketClassification:
    text = f"{title} {description}".lower()
    category: AllowedCategory = "general"
    if preferred_category in {
        "delivery",
        "billing",
        "refund",
        "technical",
        "account",
    }:
        category = preferred_category  # type: ignore[assignment]
    elif any(k in text for k in ("refund", "return", "money back")):
        category = "refund"
    elif any(k in text for k in ("invoice", "charge", "payment", "billing")):
        category = "billing"
    elif any(k in text for k in ("delivery", "shipping", "courier", "package", "order")):
        category = "delivery"
    elif any(k in text for k in ("error", "bug", "crash", "login", "app")):
        category = "technical"

    priority = TicketPriority.MEDIUM
    if any(k in text for k in ("urgent", "immediately", "fraud", "blocked")):
        priority = TicketPriority.HIGH

    return TicketClassification(
        category=category,
        priority=priority,
        required_skills=[category],
        summary=title.strip()[:240] or "Customer support request",
        confidence_score=0.0,
        classification_source="fallback",
    )


async def classify_complaint(
    *,
    title: str,
    description: str,
    chat_service: ChatService | None,
    preferred_category: str | None = None,
) -> TicketClassification:
    """Classify complaint using Sarvam AI with safe Pydantic validation and fallback."""
    fallback = _deterministic_fallback(title, description, preferred_category)
    if chat_service is None:
        return fallback

    prompt_input = f"Title: {title.strip()}\nDescription: {description.strip()}"
    try:
        result = await chat_service.generate_reply(
            system_prompt=_CLASSIFICATION_PROMPT,
            history=[ChatMessageInput(role="user", content=prompt_input)],
        )
        raw = result.content.strip()
        if raw.startswith("```"):
            raw = raw.strip("`").removeprefix("json").strip()
        parsed = json.loads(raw)
        validated = TicketClassification.model_validate(
            {**parsed, "classification_source": "sarvam"}
        )
        if preferred_category and preferred_category != "general":
            # Respect explicit customer-selected category when provided
            return validated.model_copy(
                update={
                    "category": fallback.category,
                    "required_skills": validated.required_skills
                    or [fallback.category],
                }
            )
        return validated
    except (SarvamServiceError, json.JSONDecodeError, ValidationError, ValueError) as exc:
        logger.warning("triage_fallback reason=%s", type(exc).__name__)
        return fallback
