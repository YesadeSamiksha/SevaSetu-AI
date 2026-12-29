from pydantic import BaseModel, Field

from app.models.message import MessageChannel, MessageDocument
from app.models.ticket import TicketDocument


class CustomerProfileUpdate(BaseModel):
    """Fields a customer may update on their own profile."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )
    spoken_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )


class CustomerUiTranslateRequest(BaseModel):
    """Batch UI string translation request backed by Sarvam mayura:v1."""

    target_language: str = Field(..., min_length=2, max_length=16)
    strings: dict[str, str] = Field(..., min_length=1, max_length=250)


class CustomerUiTranslateResponse(BaseModel):
    """Translated UI dictionary with fallback transparency."""

    target_language: str
    translations: dict[str, str]
    translated: bool
    partial_failure: bool = False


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
    """Customer AI chat intake payload."""

    message: str = Field(..., min_length=1, max_length=5000)
    ticket_id: str | None = None
    preferred_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )
    spoken_language: str | None = Field(
        default=None, min_length=2, max_length=16
    )


class CustomerAiChatResponse(BaseModel):
    """Structured AI chat response persisting both customer and AI turns."""

    status: str = "completed"
    ai_integrated: bool = True
    ticket_id: str
    persisted_message: MessageDocument
    ai_message: MessageDocument
    reply_text: str
    language: str
    model: str


class VoiceTranscribeResponse(BaseModel):
    """Speech-to-text transcription response."""

    transcript: str
    detected_language: str | None = None
    model: str


class VoiceSpeakRequest(BaseModel):
    """Text-to-speech synthesis request."""

    text: str = Field(..., min_length=1, max_length=1500)
    language_code: str = Field(default="en", min_length=2, max_length=16)
    speaker: str = Field(default="aayan_hi_conversational", min_length=1, max_length=64)
