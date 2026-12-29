from pydantic import BaseModel, EmailStr, Field

from app.models.message import MessageDocument
from app.models.ticket import TicketDocument


class WidgetIdentifyRequest(BaseModel):
    """Payload for identifying or creating a guest widget customer."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=32)


class WidgetCustomerSummary(BaseModel):
    """Public-safe customer summary returned by widget endpoints."""

    id: str
    full_name: str
    email: EmailStr
    phone: str | None = None
    preferred_language: str = "en"


class WidgetIdentifyResponse(BaseModel):
    """Response for widget customer identification."""

    customer: WidgetCustomerSummary
    is_returning: bool
    tickets: list[TicketDocument] = Field(default_factory=list)


class WidgetChatRequest(BaseModel):
    """Payload for no-login widget AI chat."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=32)
    order_ref: str | None = Field(default=None, max_length=64)
    category: str | None = Field(default="general", max_length=80)
    message: str = Field(..., min_length=1, max_length=5000)
    ticket_id: str | None = None
    preferred_language: str | None = Field(default=None, min_length=2, max_length=16)


class WidgetChatResponse(BaseModel):
    """Structured response for no-login widget AI chat."""

    status: str = "completed"
    ticket_id: str
    ticket_code: str
    ticket_status: str
    customer_id: str
    is_returning: bool
    persisted_message: MessageDocument
    ai_message: MessageDocument
    reply_text: str
    language: str
    model: str
    needs_human: bool = False
