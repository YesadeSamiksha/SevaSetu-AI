import inspect
import json
import logging
from typing import Literal

from pydantic import BaseModel, Field, ValidationError

from app.models.ticket import TicketPriority
from app.services.ai.chat import ChatService
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import (
    SarvamDisabledError,
    SarvamRateLimitError,
    SarvamServiceError,
)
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
    '- "department": one of ["general", "delivery", "billing", "technical", "account"]\n'
    '- "priority": one of ["low", "medium", "high", "urgent"]\n'
    '- "required_skills": array of 1-3 short lowercase skill tags (e.g., ["billing", "refund"])\n'
    '- "required_qualifications": array of 0-2 short qualification tags (e.g., ["accounting", "networking"])\n'
    '- "summary": concise 1-sentence English summary (max 240 chars)\n'
    '- "confidence_score": float between 0.0 and 1.0\n'
    "Do not include markdown fences or extra commentary."
)


class TicketClassification(BaseModel):
    """Validated structured classification produced by Sarvam AI or fallback."""

    category: AllowedCategory = "general"
    department: str = "general"
    priority: TicketPriority = TicketPriority.MEDIUM
    required_skills: list[str] = Field(default_factory=list)
    required_qualifications: list[str] = Field(default_factory=list)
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

    dept = "billing" if category == "refund" else category
    return TicketClassification(
        category=category,
        department=dept,
        priority=priority,
        required_skills=[category],
        required_qualifications=[],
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
    control: SarvamControlService | None = None,
    user_id: str | None = None,
) -> TicketClassification:
    """Classify complaint using Sarvam AI with caching, triage-specific rate limits, and safe fallback."""
    fallback = _deterministic_fallback(title, description, preferred_category)
    if chat_service is None:
        return fallback

    ctrl = control or getattr(chat_service, "_control", None) or SarvamControlService()
    model_name = getattr(chat_service, "_model", "sarvam-105b")
    sig_text = (
        f"{title.strip().lower()}\n{description.strip().lower()}\n"
        f"{(preferred_category or '').strip().lower()}"
    )

    try:
        cached = await ctrl.get_cached_triage(
            model=model_name,
            signature_text=sig_text,
        )
        if cached is not None:
            validated_cached = TicketClassification.model_validate(cached)
            await ctrl.record_usage(
                operation="triage",
                model=model_name,
                duration_ms=0.0,
                status="success",
                cache_hit=True,
            )
            return validated_cached

        ctrl.ensure_operation_enabled("triage")
        if user_id:
            await ctrl.check_rate_limit(user_id=user_id, operation="triage")
    except (SarvamDisabledError, SarvamRateLimitError) as exc:
        logger.warning("triage_blocked reason=%s", type(exc).__name__)
        # Do not silently invent a category when Sarvam is disabled/budget-exhausted:
        # keep only explicit customer-selected category or honest 'general'.
        safe_cat: AllowedCategory = (
            preferred_category
            if preferred_category
            in {"general", "delivery", "billing", "refund", "technical", "account"}
            else "general"
        )  # type: ignore[assignment]
        return TicketClassification(
            category=safe_cat,
            department="billing" if safe_cat == "refund" else safe_cat,
            priority=TicketPriority.MEDIUM,
            required_skills=[],
            required_qualifications=[],
            summary=title.strip()[:240] or "Customer support request",
            confidence_score=0.0,
            classification_source="fallback",
        )

    prompt_input = f"Title: {title.strip()}\nDescription: {description.strip()}"
    try:
        gen_params = inspect.signature(chat_service.generate_reply).parameters
        extra_kwargs: dict[str, str] = (
            {"operation": "triage"} if "operation" in gen_params else {}
        )
        result = await chat_service.generate_reply(
            system_prompt=_CLASSIFICATION_PROMPT,
            history=[ChatMessageInput(role="user", content=prompt_input)],
            **extra_kwargs,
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
            validated = validated.model_copy(
                update={
                    "category": fallback.category,
                    "required_skills": validated.required_skills
                    or [fallback.category],
                }
            )
        await ctrl.set_cached_triage(
            model=model_name,
            signature_text=sig_text,
            classification=validated.model_dump(),
        )
        return validated
    except (SarvamServiceError, json.JSONDecodeError, ValidationError, ValueError) as exc:
        logger.warning("triage_fallback reason=%s", type(exc).__name__)
        return fallback
