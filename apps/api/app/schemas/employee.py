from pydantic import BaseModel, Field

from app.models.internal_note import InternalNoteDocument
from app.models.message import MessageDocument
from app.models.ticket import TicketDocument, TicketPriority, TicketStatus
from app.services.ai.schemas import EmployeeCopilotSuggestion


class EmployeeTicketListResponse(BaseModel):
    """Paginated list of tickets assigned to the authenticated employee."""

    items: list[TicketDocument]
    total: int
    skip: int
    limit: int


class EmployeeTicketStatusUpdateRequest(BaseModel):
    """Payload for updating an assigned ticket's lifecycle status."""

    status: TicketStatus


class EmployeeInternalNoteCreateRequest(BaseModel):
    """Payload for adding an internal employee-only note to a ticket."""

    note_text: str = Field(..., min_length=1, max_length=5000)


class EmployeeProfileUpdate(BaseModel):
    """Fields an employee may update on their routing profile (never role/permissions)."""

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: str | None = Field(default=None, min_length=2, max_length=16)
    department: str | None = Field(default=None, min_length=2, max_length=80)
    skills: list[str] | None = None
    qualifications: list[str] | None = None
    experience_years: int | None = Field(default=None, ge=0, le=60)
    languages: list[str] | None = None
    language_proficiency: dict[str, str] | None = None
    is_available: bool | None = None
    max_capacity: int | None = Field(default=None, ge=1, le=100)


class EmployeeReplyRequest(BaseModel):
    """Payload for sending a customer-visible reply from an employee."""

    message_text: str = Field(..., min_length=1, max_length=5000)
    translate_to_customer_language: bool = True


class EmployeeCustomerReplyRequest(BaseModel):
    """Payload for sending a customer-visible reply from an employee."""

    message_text: str = Field(..., min_length=1, max_length=5000)
    language: str | None = Field(default=None, min_length=2, max_length=16)


class EmployeeDashboardSummaryResponse(BaseModel):
    """Operational metrics calculated strictly from the employee's assigned tickets."""

    total_assigned: int
    open_count: int
    in_progress_count: int
    pending_count: int
    resolved_count: int
    urgent_count: int
    avg_resolution_minutes: float | None = None


class EmployeeAiContextResponse(BaseModel):
    """Structured ticket context + optional Sarvam AI copilot suggestions."""

    ai_integrated: bool = True
    ticket: TicketDocument
    conversation_history: list[MessageDocument]
    internal_notes: list[InternalNoteDocument] = Field(default_factory=list)
    existing_ai_summary: str | None = None
    category: str
    priority: TicketPriority
    copilot_suggestion: EmployeeCopilotSuggestion | None = None
