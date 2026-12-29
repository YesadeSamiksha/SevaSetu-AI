from datetime import datetime, timedelta
from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.db.serialization import PyObjectId, utc_now


class TicketPriority(str, Enum):
    """Priority levels for customer support tickets."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


SLA_HOURS_BY_PRIORITY: dict[TicketPriority, int] = {
    TicketPriority.URGENT: 2,
    TicketPriority.HIGH: 6,
    TicketPriority.MEDIUM: 24,
    TicketPriority.LOW: 48,
}


def compute_sla_deadline(
    priority: TicketPriority, from_time: datetime | None = None
) -> datetime:
    """Compute an SLA deadline from priority using standard response targets."""
    base = from_time or utc_now()
    hours = SLA_HOURS_BY_PRIORITY.get(priority, 24)
    return base + timedelta(hours=hours)


class TicketStatus(str, Enum):
    """Lifecycle states for customer support tickets."""

    OPEN = "open"
    ASSIGNED = "assigned"
    IN_PROGRESS = "in_progress"
    PENDING = "pending"
    RESOLVED = "resolved"
    CLOSED = "closed"


class TicketCreate(BaseModel):
    """Payload for creating a new ticket document."""

    ticket_code: str = Field(..., min_length=3, max_length=32)
    customer_id: PyObjectId
    assigned_employee_id: PyObjectId | None = None
    order_ref: str | None = Field(default=None, max_length=64)
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=1, max_length=5000)
    detected_language: str = Field(default="en", min_length=2, max_length=16)
    category: str = Field(default="general", min_length=2, max_length=80)
    priority: TicketPriority = TicketPriority.MEDIUM
    status: TicketStatus = TicketStatus.OPEN
    sla_deadline: datetime
    ai_summary: str | None = None
    suggested_policy: str | None = None
    suggested_reply: str | None = None
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0)
    classification_source: str = "manual"
    department: str = "general"
    required_skills: list[str] = Field(default_factory=list)
    required_qualifications: list[str] = Field(default_factory=list)
    assignment_status: str = "unassigned"
    assignment_reason: str | None = None
    assignment_history: list[dict[str, Any]] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)


class TicketUpdate(BaseModel):
    """Fields allowed when updating a ticket document."""

    assigned_employee_id: PyObjectId | None = None
    priority: TicketPriority | None = None
    status: TicketStatus | None = None
    sla_deadline: datetime | None = None
    ai_summary: str | None = None
    suggested_policy: str | None = None
    suggested_reply: str | None = None
    confidence_score: float | None = Field(default=None, ge=0.0, le=1.0)
    department: str | None = None
    required_skills: list[str] | None = None
    required_qualifications: list[str] | None = None
    assignment_status: str | None = None
    assignment_reason: str | None = None
    assignment_history: list[dict[str, Any]] | None = None
    tags: list[str] | None = None


class TicketDocument(BaseModel):
    """Public/serialized representation of a MongoDB `tickets` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    ticket_code: str
    customer_id: PyObjectId
    assigned_employee_id: PyObjectId | None = None
    order_ref: str | None = None
    title: str
    description: str
    detected_language: str
    category: str
    priority: TicketPriority
    status: TicketStatus
    sla_deadline: datetime
    ai_summary: str | None = None
    suggested_policy: str | None = None
    suggested_reply: str | None = None
    confidence_score: float | None = None
    classification_source: str = "manual"
    department: str = "general"
    required_skills: list[str] = Field(default_factory=list)
    required_qualifications: list[str] = Field(default_factory=list)
    assignment_status: str = "unassigned"
    assignment_reason: str | None = None
    assignment_history: list[dict[str, Any]] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)
    # Optional read-time enrichment fields (not required in MongoDB documents)
    customer_name: str | None = None
    customer_email: str | None = None
    customer_phone: str | None = None
    assigned_employee_name: str | None = None
    last_message_preview: str | None = None
    last_message_sender: str | None = None
    message_count: int = 0
    handled_by: str | None = None
