from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies.auth import (
    get_user_repository,
    require_admin,
    to_public_user,
)
from app.api.dependencies.repositories import (
    get_audit_repository,
    get_internal_note_repository,
    get_message_repository,
    get_notification_repository,
    get_sla_policy_repository,
    get_ticket_repository,
)
from app.db.serialization import to_object_id
from app.models.audit_log import AuditLogCreate
from app.models.notification import NotificationCreate
from app.models.sla_policy import (
    SlaPolicyCreate,
    SlaPolicyDocument,
    SlaPolicyUpdate,
)
from app.models.ticket import (
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.models.user import UserPublic, UserRole, UserUpdate
from app.repositories.audit_repository import AuditRepository
from app.repositories.internal_note_repository import InternalNoteRepository
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.sla_policy_repository import SlaPolicyRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.schemas.admin import (
    AdminAiContextResponse,
    AdminAuditLogListResponse,
    AdminCategoryAnalyticsResponse,
    AdminDashboardOverviewResponse,
    AdminEmployeeListResponse,
    AdminEmployeeStatusUpdateRequest,
    AdminEmployeeWorkloadItem,
    AdminTicketAssignRequest,
    AdminTicketDetailResponse,
    AdminTicketListResponse,
    AdminTrendsResponse,
    CategoryDistributionItem,
    ComplaintTrendPoint,
)

router = APIRouter(prefix="/api/v1/admin", tags=["Admin"])


def _compute_overview(
    tickets: list[TicketDocument],
) -> AdminDashboardOverviewResponse:
    total = len(tickets)
    resolved_or_closed = [
        t
        for t in tickets
        if t.status in {TicketStatus.RESOLVED, TicketStatus.CLOSED}
    ]

    ai_rate: float | None = None
    avg_minutes: float | None = None
    sla_rate: float | None = None

    if resolved_or_closed:
        ai_assisted = sum(
            1
            for t in resolved_or_closed
            if t.ai_summary is not None or t.suggested_reply is not None
        )
        ai_rate = round((ai_assisted / len(resolved_or_closed)) * 100.0, 2)

        durations = [
            max(0.0, (t.updated_at - t.created_at).total_seconds() / 60.0)
            for t in resolved_or_closed
        ]
        avg_minutes = round(sum(durations) / len(durations), 2)

        met_sla = sum(
            1 for t in resolved_or_closed if t.updated_at <= t.sla_deadline
        )
        sla_rate = round((met_sla / len(resolved_or_closed)) * 100.0, 2)

    return AdminDashboardOverviewResponse(
        total_complaints=total,
        open_tickets=sum(1 for t in tickets if t.status == TicketStatus.OPEN),
        assigned_tickets=sum(
            1 for t in tickets if t.status == TicketStatus.ASSIGNED
        ),
        in_progress_tickets=sum(
            1 for t in tickets if t.status == TicketStatus.IN_PROGRESS
        ),
        pending_tickets=sum(
            1 for t in tickets if t.status == TicketStatus.PENDING
        ),
        resolved_tickets=sum(
            1 for t in tickets if t.status == TicketStatus.RESOLVED
        ),
        closed_tickets=sum(
            1 for t in tickets if t.status == TicketStatus.CLOSED
        ),
        urgent_tickets=sum(
            1 for t in tickets if t.priority == TicketPriority.URGENT
        ),
        ai_resolution_rate=ai_rate,
        avg_resolution_minutes=avg_minutes,
        sla_compliance_rate=sla_rate,
    )


@router.get(
    "/dashboard/overview", response_model=AdminDashboardOverviewResponse
)
async def get_admin_dashboard_overview(
    _: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> AdminDashboardOverviewResponse:
    """Return operational KPI counts and verified resolution metrics."""
    tickets = await ticket_repo.list_all(skip=0, limit=1000)
    return _compute_overview(tickets)


@router.get("/analytics/trends", response_model=AdminTrendsResponse)
async def get_complaint_trends(
    granularity: Literal["daily", "weekly"] = Query(default="daily"),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    _: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> AdminTrendsResponse:
    """Aggregate complaint counts by day or week over an optional date range."""
    rows = await ticket_repo.get_trends_aggregation(
        granularity=granularity,
        start_date=start_date,
        end_date=end_date,
    )
    return AdminTrendsResponse(
        granularity=granularity,
        items=[ComplaintTrendPoint(**row) for row in rows],
    )


@router.get(
    "/analytics/categories", response_model=AdminCategoryAnalyticsResponse
)
async def get_category_analytics(
    _: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> AdminCategoryAnalyticsResponse:
    """Return complaint counts and percentage share grouped by category."""
    rows = await ticket_repo.get_category_aggregation()
    total = sum(int(r["count"]) for r in rows)
    items = [
        CategoryDistributionItem(
            category=str(r["category"] or "uncategorized"),
            count=int(r["count"]),
            percentage=(
                round((int(r["count"]) / total) * 100.0, 2) if total > 0 else 0.0
            ),
        )
        for r in rows
    ]
    return AdminCategoryAnalyticsResponse(total=total, items=items)


@router.get("/employees", response_model=AdminEmployeeListResponse)
async def list_employees_with_workload(
    search: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _: UserPublic = Depends(require_admin),
    user_repo: UserRepository = Depends(get_user_repository),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> AdminEmployeeListResponse:
    """List employees with search, active filtering, pagination, and workload metrics."""
    employees = await user_repo.search_users(
        role=UserRole.EMPLOYEE,
        search=search,
        is_active=is_active,
        skip=skip,
        limit=limit,
    )
    total = await user_repo.count_users(
        role=UserRole.EMPLOYEE,
        search=search,
        is_active=is_active,
    )

    all_tickets = await ticket_repo.list_all(skip=0, limit=1000)
    items: list[AdminEmployeeWorkloadItem] = []
    for emp in employees:
        emp_tickets = [
            t for t in all_tickets if t.assigned_employee_id == emp.id
        ]
        items.append(
            AdminEmployeeWorkloadItem(
                employee=emp,
                assigned_count=len(emp_tickets),
                in_progress_count=sum(
                    1
                    for t in emp_tickets
                    if t.status == TicketStatus.IN_PROGRESS
                ),
                resolved_count=sum(
                    1
                    for t in emp_tickets
                    if t.status in {TicketStatus.RESOLVED, TicketStatus.CLOSED}
                ),
            )
        )

    return AdminEmployeeListResponse(
        items=items, total=total, skip=skip, limit=limit
    )


@router.patch("/employees/{employee_id}/status", response_model=UserPublic)
async def update_employee_status(
    employee_id: str,
    payload: AdminEmployeeStatusUpdateRequest,
    current_admin: UserPublic = Depends(require_admin),
    user_repo: UserRepository = Depends(get_user_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> UserPublic:
    """Activate or deactivate an employee account with safety checks."""
    try:
        to_object_id(employee_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid employee ID format.",
        ) from exc

    if employee_id == current_admin.id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own account.",
        )

    target = await user_repo.get_by_id(employee_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    if target.role == UserRole.ADMIN and not payload.is_active:
        active_admins = await user_repo.count_users(
            role=UserRole.ADMIN, is_active=True
        )
        if active_admins <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot deactivate the last active administrator.",
            )

    if target.role != UserRole.EMPLOYEE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Target account does not have the employee role.",
        )

    updated = await user_repo.update(
        employee_id, UserUpdate(is_active=payload.is_active)
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Employee not found.",
        )

    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_admin.id,
            actor_name=current_admin.full_name,
            action_type=(
                "employee_activated"
                if payload.is_active
                else "employee_deactivated"
            ),
            details={"employee_id": employee_id, "is_active": payload.is_active},
        )
    )
    return to_public_user(updated)


@router.get("/tickets", response_model=AdminTicketListResponse)
async def list_admin_tickets(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
    priority: TicketPriority | None = Query(default=None),
    category: str | None = Query(default=None),
    assigned_employee_id: str | None = Query(default=None),
    customer_id: str | None = Query(default=None),
    ticket_code: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> AdminTicketListResponse:
    """List and search all tickets with multi-field filtering and pagination."""
    items = await ticket_repo.list_all(
        status=ticket_status,
        priority=priority,
        category=category,
        assigned_employee_id=assigned_employee_id,
        customer_id=customer_id,
        ticket_code=ticket_code,
        skip=skip,
        limit=limit,
    )
    total = await ticket_repo.count_all(
        status=ticket_status,
        priority=priority,
        category=category,
        assigned_employee_id=assigned_employee_id,
        customer_id=customer_id,
        ticket_code=ticket_code,
    )
    return AdminTicketListResponse(
        items=items, total=total, skip=skip, limit=limit
    )


@router.get("/tickets/{ticket_id}", response_model=AdminTicketDetailResponse)
async def get_admin_ticket_detail(
    ticket_id: str,
    _: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    note_repo: InternalNoteRepository = Depends(get_internal_note_repository),
) -> AdminTicketDetailResponse:
    """Return ticket details with customer conversation and internal notes."""
    try:
        to_object_id(ticket_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid ticket ID format.",
        ) from exc

    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )

    messages = await message_repo.list_by_ticket(ticket.id)
    internal_notes = await note_repo.list_by_ticket(ticket.id)
    return AdminTicketDetailResponse(
        ticket=ticket,
        messages=messages,
        internal_notes=internal_notes,
    )


@router.patch("/tickets/{ticket_id}/assign", response_model=TicketDocument)
async def assign_ticket(
    ticket_id: str,
    payload: AdminTicketAssignRequest,
    current_admin: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
) -> TicketDocument:
    """Assign, reassign, or explicitly unassign a ticket."""
    try:
        to_object_id(ticket_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid ticket ID format.",
        ) from exc

    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )

    previous_employee_id = ticket.assigned_employee_id

    if payload.assigned_employee_id is None:
        updated = await ticket_repo.unassign(ticket.id)
        if updated is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Ticket not found.",
            )
        await audit_repo.create(
            AuditLogCreate(
                actor_id=current_admin.id,
                actor_name=current_admin.full_name,
                action_type="ticket_unassigned",
                ticket_code=ticket.ticket_code,
                details={"previous_employee_id": previous_employee_id},
            )
        )
        return updated

    try:
        to_object_id(payload.assigned_employee_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid employee ID format.",
        ) from exc

    employee = await user_repo.get_by_id(payload.assigned_employee_id)
    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned employee not found.",
        )
    if employee.role != UserRole.EMPLOYEE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tickets can only be assigned to users with the employee role.",
        )
    if not employee.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot assign a ticket to an inactive employee.",
        )

    next_status = (
        TicketStatus.ASSIGNED
        if ticket.status == TicketStatus.OPEN
        else ticket.status
    )
    updated = await ticket_repo.update(
        ticket.id,
        TicketUpdate(
            assigned_employee_id=employee.id,
            status=next_status,
        ),
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )

    action = (
        "ticket_reassigned" if previous_employee_id else "ticket_assigned"
    )
    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_admin.id,
            actor_name=current_admin.full_name,
            action_type=action,
            ticket_code=ticket.ticket_code,
            details={
                "previous_employee_id": previous_employee_id,
                "assigned_employee_id": employee.id,
            },
        )
    )
    if employee.id != previous_employee_id:
        await notification_repo.create(
            NotificationCreate(
                user_id=ticket.customer_id,
                message=(
                    f"Your ticket {ticket.ticket_code} has been assigned to "
                    f"{employee.full_name}."
                ),
                notification_type="ticket_assigned",
            )
        )
    return updated


@router.get("/sla/policies", response_model=list[SlaPolicyDocument])
async def list_sla_policies(
    _: UserPublic = Depends(require_admin),
    sla_repo: SlaPolicyRepository = Depends(get_sla_policy_repository),
) -> list[SlaPolicyDocument]:
    """List configured SLA policies."""
    return await sla_repo.list_all()


@router.post(
    "/sla/policies",
    response_model=SlaPolicyDocument,
    status_code=status.HTTP_201_CREATED,
)
async def create_sla_policy(
    payload: SlaPolicyCreate,
    current_admin: UserPublic = Depends(require_admin),
    sla_repo: SlaPolicyRepository = Depends(get_sla_policy_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> SlaPolicyDocument:
    """Create a new SLA policy while preventing duplicate active policies per priority."""
    if payload.is_active:
        existing_active = await sla_repo.get_active_by_priority(
            payload.priority
        )
        if existing_active is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"An active SLA policy already exists for priority "
                    f"'{payload.priority.value}'."
                ),
            )

    created = await sla_repo.create(payload)
    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_admin.id,
            actor_name=current_admin.full_name,
            action_type="sla_policy_created",
            details={
                "policy_id": created.id,
                "priority": created.priority.value,
                "is_active": created.is_active,
            },
        )
    )
    return created


@router.patch("/sla/policies/{policy_id}", response_model=SlaPolicyDocument)
async def update_sla_policy(
    policy_id: str,
    payload: SlaPolicyUpdate,
    current_admin: UserPublic = Depends(require_admin),
    sla_repo: SlaPolicyRepository = Depends(get_sla_policy_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> SlaPolicyDocument:
    """Update an SLA policy without retroactively altering existing ticket deadlines."""
    try:
        to_object_id(policy_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid SLA policy ID format.",
        ) from exc

    existing = await sla_repo.get_by_id(policy_id)
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="SLA policy not found.",
        )

    if payload.is_active is True and not existing.is_active:
        active_for_priority = await sla_repo.get_active_by_priority(
            existing.priority
        )
        if active_for_priority is not None and active_for_priority.id != policy_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"An active SLA policy already exists for priority "
                    f"'{existing.priority.value}'."
                ),
            )

    updated = await sla_repo.update(policy_id, payload)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="SLA policy not found.",
        )

    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_admin.id,
            actor_name=current_admin.full_name,
            action_type="sla_policy_updated",
            details={"policy_id": updated.id, "is_active": updated.is_active},
        )
    )
    return updated


@router.get("/audit-logs", response_model=AdminAuditLogListResponse)
async def list_audit_logs(
    actor_id: str | None = Query(default=None),
    action_type: str | None = Query(default=None),
    ticket_code: str | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    _: UserPublic = Depends(require_admin),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> AdminAuditLogListResponse:
    """Read-only paginated audit logs with multi-field filtering."""
    items = await audit_repo.list_logs(
        actor_id=actor_id,
        action_type=action_type,
        ticket_code=ticket_code,
        start_date=start_date,
        end_date=end_date,
        skip=skip,
        limit=limit,
    )
    total = await audit_repo.count_logs(
        actor_id=actor_id,
        action_type=action_type,
        ticket_code=ticket_code,
        start_date=start_date,
        end_date=end_date,
    )
    return AdminAuditLogListResponse(
        items=items, total=total, skip=skip, limit=limit
    )


@router.get("/ai-context", response_model=AdminAiContextResponse)
async def get_admin_ai_context(
    _: UserPublic = Depends(require_admin),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    sla_repo: SlaPolicyRepository = Depends(get_sla_policy_repository),
) -> AdminAiContextResponse:
    """Return structured operational summary for future admin AI assistant integration."""
    tickets = await ticket_repo.list_all(skip=0, limit=1000)
    overview = _compute_overview(tickets)

    cat_rows = await ticket_repo.get_category_aggregation()
    total = sum(int(r["count"]) for r in cat_rows)
    categories = [
        CategoryDistributionItem(
            category=str(r["category"] or "uncategorized"),
            count=int(r["count"]),
            percentage=(
                round((int(r["count"]) / total) * 100.0, 2) if total > 0 else 0.0
            ),
        )
        for r in cat_rows
    ]

    policies = await sla_repo.list_all()
    active_policies = [p for p in policies if p.is_active]

    return AdminAiContextResponse(
        ai_integrated=False,
        overview=overview,
        categories=categories,
        active_sla_policies=active_policies,
    )
