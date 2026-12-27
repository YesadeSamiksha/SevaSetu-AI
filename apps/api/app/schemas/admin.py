from typing import Literal

from pydantic import BaseModel

from app.models.audit_log import AuditLogDocument
from app.models.internal_note import InternalNoteDocument
from app.models.message import MessageDocument
from app.models.sla_policy import SlaPolicyDocument
from app.models.ticket import TicketDocument
from app.models.user import UserPublic


class AdminDashboardOverviewResponse(BaseModel):
    """Operational overview metrics for the Admin Command Center."""

    total_complaints: int
    open_tickets: int
    assigned_tickets: int
    in_progress_tickets: int
    pending_tickets: int
    resolved_tickets: int
    closed_tickets: int
    urgent_tickets: int
    ai_resolution_rate: float | None = None
    avg_resolution_minutes: float | None = None
    sla_compliance_rate: float | None = None


class ComplaintTrendPoint(BaseModel):
    """Single bucket in daily/weekly complaint trends."""

    period: str
    count: int


class AdminTrendsResponse(BaseModel):
    """Complaint trends aggregation response."""

    granularity: Literal["daily", "weekly"]
    items: list[ComplaintTrendPoint]


class CategoryDistributionItem(BaseModel):
    """Ticket count and share for a single category."""

    category: str
    count: int
    percentage: float


class AdminCategoryAnalyticsResponse(BaseModel):
    """Complaint category distribution response."""

    total: int
    items: list[CategoryDistributionItem]


class AdminEmployeeWorkloadItem(BaseModel):
    """Employee profile paired with live workload counts."""

    employee: UserPublic
    assigned_count: int
    in_progress_count: int
    resolved_count: int


class AdminEmployeeListResponse(BaseModel):
    """Paginated list of employees and their workload metrics."""

    items: list[AdminEmployeeWorkloadItem]
    total: int
    skip: int
    limit: int


class AdminEmployeeStatusUpdateRequest(BaseModel):
    """Payload for activating or deactivating an employee account."""

    is_active: bool


class AdminTicketListResponse(BaseModel):
    """Paginated list of tickets for administrative management."""

    items: list[TicketDocument]
    total: int
    skip: int
    limit: int


class AdminTicketDetailResponse(BaseModel):
    """Full administrative ticket view including messages and internal notes."""

    ticket: TicketDocument
    messages: list[MessageDocument]
    internal_notes: list[InternalNoteDocument]


class AdminTicketAssignRequest(BaseModel):
    """Payload for assigning or unassigning a ticket."""

    assigned_employee_id: str | None = None


class AdminAuditLogListResponse(BaseModel):
    """Paginated read-only audit log list."""

    items: list[AuditLogDocument]
    total: int
    skip: int
    limit: int


class AdminAiContextResponse(BaseModel):
    """Structured operational summary for future admin AI assistant integration."""

    ai_integrated: bool = False
    overview: AdminDashboardOverviewResponse
    categories: list[CategoryDistributionItem]
    active_sla_policies: list[SlaPolicyDocument]
