from pydantic import BaseModel, Field

from app.models.message import MessageChannel, MessageDocument
from app.models.ticket import TicketDocument


class CustomerProfileUpdate(BaseModel):
    """Fields a customer may update on their own profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )


class CustomerTicketCreateRequest(BaseModel):
    """Customer-submitted complaint/ticket payload."""

    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5, max_length=5000)
    order_ref: str | None = Field(default=None, max_length=64)
    category: str = Field(default="general", min_length=2, max_length=80)
    detected_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )


class CustomerTicketListResponse(BaseModel):
    """Paginated list of customer tickets."""

    items: list[TicketDocument]
    total: int
    skip: int
    limit: int


class CustomerMessageCreateRequest(BaseModel):
    """Customer message payload for an existing ticket."""

    original_text: str = Field(..., min_length=1, max_length=5000)
    language: str | None = Field(default=None, min_length=2, max_length=16)
    channel: MessageChannel = MessageChannel.CHAT


class CustomerAiChatRequest(BaseModel):
    """Customer AI chat intake payload (placeholder until Sarvam AI milestone)."""

    message: str = Field(..., min_length=1, max_length=5000)
    ticket_id: str | None = None
    preferred_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )


class CustomerAiChatResponse(BaseModel):
    """Placeholder response confirming message persistence without AI fabrication."""

    status: str = "placeholder"
    ai_integrated: bool = False
    ticket_id: str
    persisted_message: MessageDocument
    placeholder_reply: str
