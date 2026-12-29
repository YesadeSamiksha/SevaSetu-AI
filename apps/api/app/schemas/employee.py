from typing import Literal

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
    translate_to_customer_language: bool = True


class EmployeeQueueCountsResponse(BaseModel):
    """Counts for each shared LiveChat-style inbox queue."""

    all_open: int = 0
    my: int = 0
    unassigned: int = 0
    priority: int = 0
    ai: int = 0
    pending: int = 0
    resolved: int = 0


class EmployeeTeammateResponse(BaseModel):
    """Summary of an active teammate for transfer/mention UI."""

    id: str
    full_name: str
    email: str
    department: str = "general"
    languages: list[str] = Field(default_factory=lambda: ["en"])
    is_available: bool = True
    max_capacity: int = 10
    active_ticket_count: int = 0


class EmployeeTicketTransferRequest(BaseModel):
    """Payload for transferring a ticket to another employee or back to unassigned."""

    target_employee_id: str | None = None
    note_text: str | None = Field(default=None, max_length=2000)


class EmployeeTicketPriorityUpdateRequest(BaseModel):
    """Payload for updating a ticket's priority and recomputing its SLA."""

    priority: TicketPriority


class EmployeeTicketTagsUpdateRequest(BaseModel):
    """Payload for replacing a ticket's tag list."""

    tags: list[str] = Field(default_factory=list)


class EmployeeAiTransformRequest(BaseModel):
    """Payload for AI writing/summarization transforms in the agent composer."""

    text: str = Field(..., min_length=1, max_length=5000)
    mode: Literal[
        "grammar",
        "polite",
        "formal",
        "rephrase",
        "expand",
        "summarize_to_note",
    ]
    ticket_id: str | None = None


class EmployeeAiTransformResponse(BaseModel):
    """Result from the AI writing/summarization transform endpoint."""

    result_text: str
    mode: str
    title: str | None = None
    model: str | None = None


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
