from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.db.serialization import PyObjectId, utc_now
from app.models.ticket import TicketPriority


class SlaPolicyCreate(BaseModel):
    """Payload for creating an SLA policy."""

    priority: TicketPriority
    first_response_minutes: int = Field(..., gt=0, le=43200)
    resolution_minutes: int = Field(..., gt=0, le=43200)
    is_active: bool = True


class SlaPolicyUpdate(BaseModel):
    """Payload for updating an SLA policy."""

    first_response_minutes: int | None = Field(
        default=None, gt=0, le=43200
    )
    resolution_minutes: int | None = Field(default=None, gt=0, le=43200)
    is_active: bool | None = None


class SlaPolicyDocument(BaseModel):
    """Serialized representation of a MongoDB `sla_policies` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    priority: TicketPriority
    first_response_minutes: int
    resolution_minutes: int
    is_active: bool
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)
