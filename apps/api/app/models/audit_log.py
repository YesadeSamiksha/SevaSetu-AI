from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.db.serialization import PyObjectId, utc_now


class AuditLogCreate(BaseModel):
    """Payload for creating an immutable audit log entry."""

    actor_id: PyObjectId
    actor_name: str = Field(..., min_length=1, max_length=120)
    action_type: str = Field(..., min_length=2, max_length=80)
    ticket_code: str | None = Field(default=None, max_length=32)
    details: dict[str, Any] = Field(default_factory=dict)


class AuditLogDocument(BaseModel):
    """Serialized representation of a MongoDB `audit_logs` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    actor_id: PyObjectId
    actor_name: str
    action_type: str
    ticket_code: str | None = None
    details: dict[str, Any]
    created_at: datetime = Field(default_factory=utc_now)
