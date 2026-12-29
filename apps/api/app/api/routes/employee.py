import json

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies.ai import (
    get_chat_service,
    get_sarvam_control_service,
    get_translation_service,
)
from app.api.dependencies.auth import (
    get_user_repository,
    require_employee,
    to_public_user,
)
from app.api.dependencies.repositories import (
    get_audit_repository,
    get_internal_note_repository,
    get_message_repository,
    get_notification_repository,
    get_ticket_repository,
)
from app.models.audit_log import AuditLogCreate, AuditLogDocument
from app.models.internal_note import InternalNoteCreate, InternalNoteDocument
from app.models.message import MessageChannel, MessageCreate, MessageDocument, SenderRole
from app.models.notification import NotificationCreate, NotificationDocument
from app.models.ticket import (
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)
from app.models.user import UserPublic, UserUpdate
from app.repositories.audit_repository import AuditRepository
from app.repositories.internal_note_repository import InternalNoteRepository
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.schemas.employee import (
    EmployeeAiContextResponse,
    EmployeeCustomerReplyRequest,
    EmployeeDashboardSummaryResponse,
    EmployeeInternalNoteCreateRequest,
    EmployeeProfileUpdate,
    EmployeeReplyRequest,
    EmployeeTicketListResponse,
    EmployeeTicketStatusUpdateRequest,
)
from app.services.ai.chat import ChatService
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import SarvamServiceError
from app.services.ai.prompts import EMPLOYEE_COPILOT_SYSTEM_PROMPT
from app.services.ai.schemas import ChatMessageInput, EmployeeCopilotSuggestion
from app.services.ai.translation import TranslationService
from app.services.ai.translation import TranslationService

router = APIRouter(prefix="/api/v1/employee", tags=["Employee"])

_ALLOWED_STATUS_TRANSITIONS: dict[TicketStatus, set[TicketStatus]] = {
    TicketStatus.OPEN: {TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS},
    TicketStatus.ASSIGNED: {
        TicketStatus.IN_PROGRESS,
        TicketStatus.PENDING,
        TicketStatus.RESOLVED,
        TicketStatus.CLOSED,
    },
    TicketStatus.IN_PROGRESS: {
        TicketStatus.PENDING,
        TicketStatus.RESOLVED,
        TicketStatus.CLOSED,
    },
    TicketStatus.PENDING: {
        TicketStatus.IN_PROGRESS,
        TicketStatus.RESOLVED,
        TicketStatus.CLOSED,
    },
    TicketStatus.RESOLVED: {TicketStatus.CLOSED, TicketStatus.IN_PROGRESS},
    TicketStatus.CLOSED: set(),
}


async def _get_assigned_ticket(
    ticket_id: str,
    employee_id: str,
    ticket_repo: TicketRepository,
) -> TicketDocument:
    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )
    if ticket.assigned_employee_id != employee_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ticket.",
        )
    return ticket


@router.get("/profile", response_model=UserPublic)
async def get_employee_profile(
    current_user: UserPublic = Depends(require_employee),
) -> UserPublic:
    """Return the authenticated employee's profile."""
    return current_user


@router.patch("/profile", response_model=UserPublic)
async def update_employee_profile(
    payload: EmployeeProfileUpdate,
    current_user: UserPublic = Depends(require_employee),
    user_repo: UserRepository = Depends(get_user_repository),
) -> UserPublic:
    """Update the authenticated employee's skills, languages, availability, and capacity."""
    updates = UserUpdate(
        full_name=payload.full_name.strip() if payload.full_name else None,
        preferred_language=(
            payload.preferred_language.strip()
            if payload.preferred_language
            else None
        ),
        department=payload.department.strip() if payload.department else None,
        skills=[s.strip().lower() for s in payload.skills if s.strip()]
        if payload.skills is not None
        else None,
        qualifications=[
            q.strip().lower() for q in payload.qualifications if q.strip()
        ]
        if payload.qualifications is not None
        else None,
        experience_years=payload.experience_years,
        languages=[
            lang.strip().lower() for lang in payload.languages if lang.strip()
        ]
        if payload.languages is not None
        else None,
        language_proficiency=payload.language_proficiency,
        is_available=payload.is_available,
        max_capacity=payload.max_capacity,
    )
    updated = await user_repo.update(current_user.id, updates)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Employee profile not found.",
        )
    return to_public_user(updated)


@router.get("/tickets", response_model=EmployeeTicketListResponse)
async def list_assigned_tickets(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
    priority: TicketPriority | None = Query(default=None),
    include_unassigned: bool = Query(default=True),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> EmployeeTicketListResponse:
    """List tickets assigned to the employee and optionally unassigned open queue tickets."""
    items = await ticket_repo.list_employee_queue(
        employee_id=current_user.id,
        status=ticket_status,
        priority=priority,
        include_unassigned=include_unassigned,
        skip=skip,
        limit=limit,
    )
    total = await ticket_repo.count_employee_queue(
        employee_id=current_user.id,
        status=ticket_status,
        priority=priority,
        include_unassigned=include_unassigned,
    )
    return EmployeeTicketListResponse(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get("/tickets/{ticket_id}", response_model=TicketDocument)
async def get_assigned_ticket(
    ticket_id: str,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> TicketDocument:
    """Retrieve a single ticket assigned to the authenticated employee."""
    return await _get_assigned_ticket(ticket_id, current_user.id, ticket_repo)


@router.patch("/tickets/{ticket_id}/status", response_model=TicketDocument)
async def update_ticket_status(
    ticket_id: str,
    payload: EmployeeTicketStatusUpdateRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
    notification_repo: NotificationRepository = Depends(get_notification_repository),
    user_repo: UserRepository = Depends(get_user_repository),
) -> TicketDocument:
    """Transition an assigned ticket's status, record audit log, and queue resolution notification."""
    ticket = await _get_assigned_ticket(ticket_id, current_user.id, ticket_repo)

    if payload.status == TicketStatus.OPEN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Employees cannot revert a ticket to 'open'.",
        )

    allowed = _ALLOWED_STATUS_TRANSITIONS.get(ticket.status, set())
    if payload.status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Invalid status transition from '{ticket.status.value}' "
                f"to '{payload.status.value}'."
            ),
        )

    updated = await ticket_repo.update(
        ticket.id, TicketUpdate(status=payload.status)
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )

    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_user.id,
            actor_name=current_user.full_name,
            action_type="ticket_status_updated",
            ticket_code=ticket.ticket_code,
            details={
                "from_status": ticket.status.value,
                "to_status": payload.status.value,
            },
        )
    )

    if payload.status in {TicketStatus.RESOLVED, TicketStatus.CLOSED}:
        customer = await user_repo.get_by_id(ticket.customer_id)
        customer_email = customer.email if customer is not None else "unknown"
        notification = await notification_repo.create(
            NotificationCreate(
                user_id=ticket.customer_id,
                message=(
                    f"Resolution summary queued for email ({customer_email}) "
                    f"for ticket {ticket.ticket_code}."
                ),
                notification_type="ticket_resolution",
                is_read=False,
            )
        )
        await audit_repo.create(
            AuditLogCreate(
                actor_id=current_user.id,
                actor_name=current_user.full_name,
                action_type="resolution_notification_queued",
                ticket_code=ticket.ticket_code,
                details={
                    "notification_id": notification.id,
                    "customer_email": customer_email,
                    "status": payload.status.value,
                },
            )
        )

    return updated


@router.post(
    "/tickets/{ticket_id}/reply",
    response_model=MessageDocument,
    status_code=status.HTTP_201_CREATED,
)
async def send_customer_reply(
    ticket_id: str,
    payload: EmployeeCustomerReplyRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> MessageDocument:
    """Send a customer-visible reply; auto-assigns unassigned tickets and moves open/assigned to in_progress."""
    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )
    if (
        ticket.assigned_employee_id is not None
        and ticket.assigned_employee_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ticket.",
        )

    updates: dict[str, object] = {}
    if ticket.assigned_employee_id is None:
        updates["assigned_employee_id"] = current_user.id
    if ticket.status in {TicketStatus.OPEN, TicketStatus.ASSIGNED}:
        updates["status"] = TicketStatus.IN_PROGRESS

    if updates:
        await ticket_repo.update(ticket.id, TicketUpdate(**updates))

    message = await message_repo.create(
        MessageCreate(
            ticket_id=ticket.id,
            sender_role=SenderRole.EMPLOYEE,
            sender_id=current_user.id,
            original_text=payload.message_text.strip(),
            language=(payload.language or ticket.detected_language or "en").strip(),
            channel=MessageChannel.CHAT,
        )
    )
    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_user.id,
            actor_name=current_user.full_name,
            action_type="employee_reply_sent",
            ticket_code=ticket.ticket_code,
            details={
                "message_id": message.id,
                "auto_assigned": ticket.assigned_employee_id is None,
            },
        )
    )
    return message


@router.post(
    "/tickets/{ticket_id}/notes",
    response_model=InternalNoteDocument,
    status_code=status.HTTP_201_CREATED,
)
async def create_internal_note(
    ticket_id: str,
    payload: EmployeeInternalNoteCreateRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    note_repo: InternalNoteRepository = Depends(get_internal_note_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> InternalNoteDocument:
    """Create an internal employee-only note on an assigned ticket."""
    ticket = await _get_assigned_ticket(ticket_id, current_user.id, ticket_repo)
    note = await note_repo.create(
        InternalNoteCreate(
            ticket_id=ticket.id,
            author_id=current_user.id,
            author_name=current_user.full_name,
            note_text=payload.note_text.strip(),
        )
    )
    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_user.id,
            actor_name=current_user.full_name,
            action_type="internal_note_added",
            ticket_code=ticket.ticket_code,
            details={"note_id": note.id},
        )
    )
    return note


@router.get(
    "/tickets/{ticket_id}/notes",
    response_model=list[InternalNoteDocument],
)
async def list_internal_notes(
    ticket_id: str,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    note_repo: InternalNoteRepository = Depends(get_internal_note_repository),
) -> list[InternalNoteDocument]:
    """List internal employee-only notes for an assigned ticket."""
    ticket = await _get_assigned_ticket(ticket_id, current_user.id, ticket_repo)
    return await note_repo.list_by_ticket(ticket.id)


@router.get(
    "/tickets/{ticket_id}/messages",
    response_model=list[MessageDocument],
)
async def list_employee_ticket_messages(
    ticket_id: str,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
) -> list[MessageDocument]:
    """List customer/AI/employee messages for an assigned or open unassigned ticket."""
    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )
    is_assigned = ticket.assigned_employee_id == current_user.id
    is_open_queue = (
        ticket.assigned_employee_id is None and ticket.status == TicketStatus.OPEN
    )
    if not (is_assigned or is_open_queue):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ticket.",
        )
    return await message_repo.list_by_ticket(ticket.id, limit=100)


@router.post(
    "/tickets/{ticket_id}/messages",
    response_model=MessageDocument,
    status_code=status.HTTP_201_CREATED,
)
async def send_employee_reply(
    ticket_id: str,
    payload: EmployeeReplyRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
    audit_repo: AuditRepository = Depends(get_audit_repository),
    translation_service: TranslationService = Depends(get_translation_service),
) -> MessageDocument:
    """Send a customer-visible reply on an assigned ticket."""
    ticket = await _get_assigned_ticket(ticket_id, current_user.id, ticket_repo)
    cleaned_text = payload.message_text.strip()
    translated_text: str | None = None

    if (
        payload.translate_to_customer_language
        and ticket.detected_language.strip().lower() not in {"en", "en-in"}
    ):
        try:
            translation = await translation_service.translate(
                text=cleaned_text,
                target_language=ticket.detected_language,
                source_language="en",
            )
            translated_text = translation.translated_text
        except SarvamServiceError:
            translated_text = None

    created = await message_repo.create(
        MessageCreate(
            ticket_id=ticket.id,
            sender_role=SenderRole.EMPLOYEE,
            sender_id=current_user.id,
            original_text=cleaned_text,
            translated_text=translated_text,
            language=ticket.detected_language,
            channel=MessageChannel.CHAT,
        )
    )
    await notification_repo.create(
        NotificationCreate(
            user_id=ticket.customer_id,
            message=(
                f"{current_user.full_name} replied to your ticket "
                f"{ticket.ticket_code}."
            ),
            notification_type="ticket_reply",
        )
    )
    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_user.id,
            actor_name=current_user.full_name,
            action_type="employee_reply_sent",
            ticket_code=ticket.ticket_code,
            details={"message_id": created.id},
        )
    )
    return created


@router.get("/notifications", response_model=list[NotificationDocument])
async def list_employee_notifications(
    unread_only: bool = Query(default=False),
    current_user: UserPublic = Depends(require_employee),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
) -> list[NotificationDocument]:
    """List notifications belonging to the authenticated employee."""
    return await notification_repo.list_by_user(
        user_id=current_user.id,
        unread_only=unread_only,
    )


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=NotificationDocument,
)
async def mark_employee_notification_read(
    notification_id: str,
    current_user: UserPublic = Depends(require_employee),
    notification_repo: NotificationRepository = Depends(
        get_notification_repository
    ),
) -> NotificationDocument:
    """Mark one of the authenticated employee's notifications as read."""
    notification = await notification_repo.get_by_id(notification_id)
    if notification is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    if notification.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this notification.",
        )
    updated = await notification_repo.mark_as_read(notification_id)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    return updated


@router.get(
    "/dashboard/summary",
    response_model=EmployeeDashboardSummaryResponse,
)
async def get_employee_dashboard_summary(
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> EmployeeDashboardSummaryResponse:
    """Compute summary metrics from tickets assigned to the authenticated employee."""
    assigned = await ticket_repo.list_by_employee(
        employee_id=current_user.id, skip=0, limit=500
    )

    open_count = sum(
        1
        for t in assigned
        if t.status in {TicketStatus.OPEN, TicketStatus.ASSIGNED}
    )
    in_progress_count = sum(
        1 for t in assigned if t.status == TicketStatus.IN_PROGRESS
    )
    pending_count = sum(
        1 for t in assigned if t.status == TicketStatus.PENDING
    )
    resolved_tickets = [
        t
        for t in assigned
        if t.status in {TicketStatus.RESOLVED, TicketStatus.CLOSED}
    ]
    urgent_count = sum(
        1 for t in assigned if t.priority == TicketPriority.URGENT
    )

    avg_minutes: float | None = None
    if resolved_tickets:
        durations = [
            max(0.0, (t.updated_at - t.created_at).total_seconds() / 60.0)
            for t in resolved_tickets
        ]
        avg_minutes = round(sum(durations) / len(durations), 2)

    return EmployeeDashboardSummaryResponse(
        total_assigned=len(assigned),
        open_count=open_count,
        in_progress_count=in_progress_count,
        pending_count=pending_count,
        resolved_count=len(resolved_tickets),
        urgent_count=urgent_count,
        avg_resolution_minutes=avg_minutes,
    )


@router.get("/activity", response_model=list[AuditLogDocument])
async def get_employee_activity(
    limit: int = Query(default=20, ge=1, le=100),
    current_user: UserPublic = Depends(require_employee),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> list[AuditLogDocument]:
    """Return recent audit activity performed by the authenticated employee."""
    return await audit_repo.list_by_actor(actor_id=current_user.id, limit=limit)


@router.get(
    "/tickets/{ticket_id}/ai-context",
    response_model=EmployeeAiContextResponse,
)
async def get_ticket_ai_context(
    ticket_id: str,
    include_suggestions: bool = Query(default=False),
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    note_repo: InternalNoteRepository = Depends(get_internal_note_repository),
    chat_service: ChatService = Depends(get_chat_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> EmployeeAiContextResponse:
    """Return structured ticket + conversation + internal notes context and optional AI suggestions."""
    ticket = await _get_assigned_ticket(ticket_id, current_user.id, ticket_repo)
    conversation = await message_repo.list_by_ticket(ticket.id)
    notes = await note_repo.list_by_ticket(ticket.id)

    suggestion: EmployeeCopilotSuggestion | None = None
    if include_suggestions:
        try:
            control.ensure_operation_enabled("chat")
            await control.check_rate_limit(user_id=current_user.id, operation="chat")
        except SarvamServiceError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
        context_blob = (
            f"Ticket {ticket.ticket_code} | Category: {ticket.category} | "
            f"Priority: {ticket.priority.value} | Status: {ticket.status.value}\n"
            f"Title: {ticket.title}\nDescription: {ticket.description}\n"
            f"Messages: {[m.original_text for m in conversation[-8:]]}\n"
            f"Internal Notes: {[n.note_text for n in notes[:5]]}"
        )
        try:
            reply = await chat_service.generate_reply(
                system_prompt=EMPLOYEE_COPILOT_SYSTEM_PROMPT,
                history=[ChatMessageInput(role="user", content=context_blob)],
            )
            try:
                parsed = json.loads(reply.content)
                suggestion = EmployeeCopilotSuggestion(
                    summary=str(parsed.get("summary") or reply.content),
                    suggested_response=str(parsed.get("suggested_response") or ""),
                    suggested_next_actions=list(
                        parsed.get("suggested_next_actions") or []
                    ),
                    model=reply.model,
                )
            except (json.JSONDecodeError, TypeError):
                suggestion = EmployeeCopilotSuggestion(
                    summary=reply.content,
                    suggested_response="",
                    suggested_next_actions=[],
                    model=reply.model,
                )
        except SarvamServiceError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail=exc.message,
            ) from exc

    return EmployeeAiContextResponse(
        ai_integrated=include_suggestions,
        ticket=ticket,
        conversation_history=conversation,
        internal_notes=notes,
        existing_ai_summary=ticket.ai_summary,
        category=ticket.category,
        priority=ticket.priority,
        copilot_suggestion=suggestion,
    )
