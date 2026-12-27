from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field

from app.db.serialization import PyObjectId, utc_now


class SenderRole(str, Enum):
    """Originating role for a ticket message."""

    CUSTOMER = "customer"
    AI = "ai"
    EMPLOYEE = "employee"


class MessageChannel(str, Enum):
    """Communication channel used for a message."""

    CHAT = "chat"
    VOICE = "voice"


class MessageCreate(BaseModel):
    """Payload for creating a new message document."""

    ticket_id: PyObjectId
    sender_role: SenderRole
    sender_id: PyObjectId | None = None
    original_text: str = Field(..., min_length=1, max_length=5000)
    translated_text: str | None = Field(default=None, max_length=5000)
    language: str = Field(default="en", min_length=2, max_length=16)
    channel: MessageChannel = MessageChannel.CHAT


class MessageDocument(BaseModel):
    """Serialized representation of a MongoDB `messages` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    ticket_id: PyObjectId
    sender_role: SenderRole
    sender_id: PyObjectId | None = None
    original_text: str
    translated_text: str | None = None
    language: str
    channel: MessageChannel
    created_at: datetime = Field(default_factory=utc_now)
