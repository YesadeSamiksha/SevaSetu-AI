from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.db.serialization import PyObjectId, utc_now


class InternalNoteCreate(BaseModel):
    """Payload for creating an internal employee-only note."""

    ticket_id: PyObjectId
    author_id: PyObjectId
    author_name: str = Field(..., min_length=1, max_length=120)
    note_text: str = Field(..., min_length=1, max_length=5000)


class InternalNoteDocument(BaseModel):
    """Serialized representation of a MongoDB `internal_notes` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    ticket_id: PyObjectId
    author_id: PyObjectId
    author_name: str
    note_text: str
    created_at: datetime = Field(default_factory=utc_now)
