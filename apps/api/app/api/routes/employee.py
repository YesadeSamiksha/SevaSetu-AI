import json
from typing import Any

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
    compute_sla_deadline,
)
from app.models.user import UserPublic, UserRole, UserUpdate
from app.repositories.audit_repository import AuditRepository
from app.repositories.internal_note_repository import InternalNoteRepository
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository
from app.schemas.employee import (
    EmployeeAiContextResponse,
    EmployeeAiTransformRequest,
    EmployeeAiTransformResponse,
    EmployeeCustomerReplyRequest,
    EmployeeDashboardSummaryResponse,
    EmployeeInternalNoteCreateRequest,
    EmployeeProfileUpdate,
    EmployeeQueueCountsResponse,
    EmployeeReplyRequest,
    EmployeeTeammateResponse,
    EmployeeTicketListResponse,
    EmployeeTicketPriorityUpdateRequest,
    EmployeeTicketStatusUpdateRequest,
    EmployeeTicketTagsUpdateRequest,
    EmployeeTicketTransferRequest,
)
from app.services.ai.chat import ChatService
from app.services.ai.control import SarvamControlService
from app.services.ai.exceptions import SarvamRateLimitError, SarvamServiceError
from app.services.ai.prompts import EMPLOYEE_COPILOT_SYSTEM_PROMPT
from app.services.ai.schemas import ChatMessageInput, EmployeeCopilotSuggestion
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

_ALLOWED_QUEUES = {
    "all_open",
    "my",
    "unassigned",
    "priority",
    "ai",
    "pending",
    "resolved",
    "all",
}
_ALLOWED_SORTS = {"oldest", "newest", "sla", "priority"}
_CLOSED_STATUSES = {TicketStatus.RESOLVED, TicketStatus.CLOSED}

_TRANSFORM_PROMPTS: dict[str, str] = {
    "grammar": (
        "Fix grammar, spelling, and punctuation in the customer support reply below. "
        "Keep the exact meaning and tone. Respond ONLY with the corrected text."
    ),
    "polite": (
        "Rewrite the customer support reply below to be warmer, empathetic, and polite. "
        "Keep all facts and commitments intact. Respond ONLY with the rewritten text."
    ),
    "formal": (
        "Rewrite the customer support reply below in clear, professional, formal English. "
        "Keep all facts and commitments intact. Respond ONLY with the rewritten text."
    ),
    "rephrase": (
        "Rephrase the customer support reply below to be clearer and more concise while "
        "preserving its meaning. Respond ONLY with the rewritten text."
    ),
    "expand": (
        "Expand the brief customer support draft below into a helpful, well-structured, "
        "empathetic customer reply without inventing policies or order details. "
        "Respond ONLY with the expanded reply."
    ),
}


async def _get_ticket_or_404(
    ticket_id: str,
    ticket_repo: TicketRepository,
) -> TicketDocument:
    ticket = await ticket_repo.get_by_id(ticket_id)
    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )
    return ticket


async def _get_assigned_ticket(
    ticket_id: str,
    employee_id: str,
    ticket_repo: TicketRepository,
) -> TicketDocument:
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
    if ticket.assigned_employee_id != employee_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ticket.",
        )
    return ticket


async def _lookup_users(
    user_ids: list[str],
    user_repo: UserRepository,
) -> dict[str, Any]:
    unique_ids = [uid for uid in set(user_ids) if uid]
    if not unique_ids:
        return {}
    if hasattr(user_repo, "get_by_ids"):
        return await user_repo.get_by_ids(unique_ids)
    result: dict[str, Any] = {}
    for uid in unique_ids:
        user = await user_repo.get_by_id(uid)
        if user is not None:
            result[uid] = user
    return result


async def _lookup_message_summaries(
    ticket_ids: list[str],
    message_repo: MessageRepository,
) -> dict[str, dict[str, Any]]:
    unique_ids = [tid for tid in set(ticket_ids) if tid]
    if not unique_ids:
        return {}
    if hasattr(message_repo, "get_summaries_by_tickets"):
        return await message_repo.get_summaries_by_tickets(unique_ids)
    summaries: dict[str, dict[str, Any]] = {}
    for tid in unique_ids:
        msgs = await message_repo.list_by_ticket(tid, limit=100)
        if not msgs:
            continue
        last_msg = msgs[-1]
        preview = (last_msg.original_text or "").strip()[:120] or None
        summaries[tid] = {
            "count": len(msgs),
            "last_message_preview": preview,
            "last_message_sender": last_msg.sender_role.value,
            "has_ai": any(m.sender_role == SenderRole.AI for m in msgs),
        }
    return summaries


async def _enrich_tickets(
    tickets: list[TicketDocument],
    user_repo: UserRepository,
    message_repo: MessageRepository,
) -> list[TicketDocument]:
    if not tickets:
        return []
    user_ids: list[str] = []
    for ticket in tickets:
        user_ids.append(ticket.customer_id)
        if ticket.assigned_employee_id:
            user_ids.append(ticket.assigned_employee_id)

    users_map = await _lookup_users(user_ids, user_repo)
    msg_summaries = await _lookup_message_summaries(
        [t.id for t in tickets], message_repo
    )

    enriched: list[TicketDocument] = []
    for ticket in tickets:
        customer = users_map.get(ticket.customer_id)
        assignee = (
            users_map.get(ticket.assigned_employee_id)
            if ticket.assigned_employee_id
            else None
        )
        summary = msg_summaries.get(ticket.id) or {}
        has_ai = bool(summary.get("has_ai"))
        if ticket.assigned_employee_id:
            handled_by = "human"
        elif has_ai:
            handled_by = "ai"
        else:
            handled_by = "unassigned"

        enriched.append(
            ticket.model_copy(
                update={
                    "customer_name": customer.full_name if customer else None,
                    "customer_email": str(customer.email) if customer else None,
                    "customer_phone": getattr(customer, "phone", None)
                    if customer
                    else None,
                    "assigned_employee_name": assignee.full_name
                    if assignee
                    else None,
                    "last_message_preview": summary.get("last_message_preview"),
                    "last_message_sender": summary.get("last_message_sender"),
                    "message_count": int(summary.get("count") or 0),
                    "handled_by": handled_by,
                }
            )
        )
    return enriched


async def _enrich_ticket(
    ticket: TicketDocument,
    user_repo: UserRepository,
    message_repo: MessageRepository,
) -> TicketDocument:
    return (await _enrich_tickets([ticket], user_repo, message_repo))[0]


async def _conflict_owner_name(
    ticket_id: str,
    ticket_repo: TicketRepository,
    user_repo: UserRepository,
) -> str:
    current = await ticket_repo.get_by_id(ticket_id)
    if current and current.assigned_employee_id:
        owner = await user_repo.get_by_id(current.assigned_employee_id)
        if owner is not None:
            return owner.full_name
    return "another agent"


def _is_non_english(lang: str | None) -> bool:
    if not lang:
        return False
    normalized = lang.strip().lower()
    return normalized not in {"", "en", "en-in", "en-us", "en-gb"}


def _clean_tags(raw_tags: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for tag in raw_tags:
        normalized = tag.strip().lower()[:40]
        if not normalized or normalized in seen:
            continue
        seen.add(normalized)
        cleaned.append(normalized)
        if len(cleaned) >= 10:
            break
    return cleaned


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


@router.get("/teammates", response_model=list[EmployeeTeammateResponse])
async def list_teammates(
    current_user: UserPublic = Depends(require_employee),
    user_repo: UserRepository = Depends(get_user_repository),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> list[EmployeeTeammateResponse]:
    """List active employees along with their active (non-resolved/closed) ticket counts."""
    _ = current_user
    employees = await user_repo.list_by_role(UserRole.EMPLOYEE, limit=200)
    active_employees = [emp for emp in employees if emp.is_active]

    results: list[EmployeeTeammateResponse] = []
    for emp in active_employees:
        assigned = await ticket_repo.list_by_employee(
            employee_id=emp.id, skip=0, limit=500
        )
        active_count = sum(1 for t in assigned if t.status not in _CLOSED_STATUSES)
        results.append(
            EmployeeTeammateResponse(
                id=emp.id,
                full_name=emp.full_name,
                email=str(emp.email),
                department=emp.department,
                languages=emp.languages,
                is_available=emp.is_available,
                max_capacity=emp.max_capacity,
                active_ticket_count=active_count,
            )
        )
    return results


@router.get("/tickets", response_model=EmployeeTicketListResponse)
async def list_assigned_tickets(
    ticket_status: TicketStatus | None = Query(default=None, alias="status"),
    priority: TicketPriority | None = Query(default=None),
    queue: str | None = Query(default=None),
    sort: str = Query(default="oldest"),
    search: str | None = Query(default=None),
    include_unassigned: bool = Query(default=True),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
) -> EmployeeTicketListResponse:
    """List shared inbox tickets (by queue if provided, else backwards-compatible employee queue)."""
    if queue is not None:
        normalized_queue = queue.strip().lower()
        if normalized_queue not in _ALLOWED_QUEUES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid queue '{queue}'. Allowed: {sorted(_ALLOWED_QUEUES)}.",
            )
        normalized_sort = sort.strip().lower()
        if normalized_sort not in _ALLOWED_SORTS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid sort '{sort}'. Allowed: {sorted(_ALLOWED_SORTS)}.",
            )
        items = await ticket_repo.list_inbox_tickets(
            employee_id=current_user.id,
            queue=normalized_queue,
            sort_by=normalized_sort,
            search=search,
            status=ticket_status,
            priority=priority,
            skip=skip,
            limit=limit,
        )
        total = await ticket_repo.count_inbox_tickets(
            employee_id=current_user.id,
            queue=normalized_queue,
            search=search,
            status=ticket_status,
            priority=priority,
        )
    else:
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

    enriched_items = await _enrich_tickets(items, user_repo, message_repo)
    return EmployeeTicketListResponse(
        items=enriched_items,
        total=total,
        skip=skip,
        limit=limit,
    )


@router.get("/tickets/counts", response_model=EmployeeQueueCountsResponse)
async def get_ticket_queue_counts(
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
) -> EmployeeQueueCountsResponse:
    """Return counts for all 7 LiveChat-style shared agent inbox queues."""
    counts = await ticket_repo.get_employee_queue_counts(current_user.id)
    return EmployeeQueueCountsResponse(**counts)


@router.get("/tickets/{ticket_id}", response_model=TicketDocument)
async def get_assigned_ticket(
    ticket_id: str,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
) -> TicketDocument:
    """Retrieve any ticket for team visibility/peeking with customer & message enrichment."""
    _ = current_user
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
    return await _enrich_ticket(ticket, user_repo, message_repo)


@router.post("/tickets/{ticket_id}/claim", response_model=TicketDocument)
async def claim_ticket(
    ticket_id: str,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> TicketDocument:
    """Atomically claim an unassigned ticket (or confirm ownership). Returns 409 if peer-owned."""
    existing = await _get_ticket_or_404(ticket_id, ticket_repo)
    claimed = await ticket_repo.claim_ticket(existing.id, current_user.id)
    if claimed is None:
        owner_name = await _conflict_owner_name(existing.id, ticket_repo, user_repo)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ticket is already claimed by {owner_name}.",
        )

    if claimed.status == TicketStatus.OPEN:
        updated = await ticket_repo.update(
            claimed.id, TicketUpdate(status=TicketStatus.ASSIGNED)
        )
        if updated is not None:
            claimed = updated

    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_user.id,
            actor_name=current_user.full_name,
            action_type="ticket_claimed",
            ticket_code=claimed.ticket_code,
            details={
                "previous_employee_id": existing.assigned_employee_id,
                "assigned_employee_id": current_user.id,
            },
        )
    )
    return await _enrich_ticket(claimed, user_repo, message_repo)


@router.post("/tickets/{ticket_id}/transfer", response_model=TicketDocument)
async def transfer_ticket(
    ticket_id: str,
    payload: EmployeeTicketTransferRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    note_repo: InternalNoteRepository = Depends(get_internal_note_repository),
    notification_repo: NotificationRepository = Depends(get_notification_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> TicketDocument:
    """Transfer a ticket to another active employee, or pass null to return it to unassigned queue."""
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
    if (
        ticket.assigned_employee_id is not None
        and ticket.assigned_employee_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ticket.",
        )

    target_user = None
    if payload.target_employee_id is None:
        updated = await ticket_repo.unassign(ticket.id)
    else:
        target_user = await user_repo.get_by_id(payload.target_employee_id)
        if target_user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Target employee not found.",
            )
        if target_user.role != UserRole.EMPLOYEE or not target_user.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Target user must be an active employee.",
            )
        update_fields: dict[str, object] = {
            "assigned_employee_id": target_user.id,
            "assignment_status": "assigned",
        }
        if ticket.status == TicketStatus.OPEN:
            update_fields["status"] = TicketStatus.ASSIGNED
        updated = await ticket_repo.update(ticket.id, TicketUpdate(**update_fields))

    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found.",
        )

    note_id: str | None = None
    if payload.note_text and payload.note_text.strip():
        note = await note_repo.create(
            InternalNoteCreate(
                ticket_id=ticket.id,
                author_id=current_user.id,
                author_name=current_user.full_name,
                note_text=payload.note_text.strip(),
            )
        )
        note_id = note.id

    if target_user is not None:
        await notification_repo.create(
            NotificationCreate(
                user_id=target_user.id,
                message=(
                    f"{current_user.full_name} transferred ticket "
                    f"{ticket.ticket_code} to you."
                ),
                notification_type="ticket_transfer",
            )
        )
        await notification_repo.create(
            NotificationCreate(
                user_id=ticket.customer_id,
                message=(
                    f"Your ticket {ticket.ticket_code} has been handed off to "
                    f"{target_user.full_name}."
                ),
                notification_type="ticket_transfer",
            )
        )
    else:
        await notification_repo.create(
            NotificationCreate(
                user_id=ticket.customer_id,
                message=(
                    f"Your ticket {ticket.ticket_code} has been returned to the "
                    f"shared support queue for reassignment."
                ),
                notification_type="ticket_transfer",
            )
        )

    await audit_repo.create(
        AuditLogCreate(
            actor_id=current_user.id,
            actor_name=current_user.full_name,
            action_type="ticket_transferred",
            ticket_code=ticket.ticket_code,
            details={
                "from_employee_id": ticket.assigned_employee_id,
                "to_employee_id": target_user.id if target_user else None,
                "note_id": note_id,
            },
        )
    )
    return await _enrich_ticket(updated, user_repo, message_repo)


@router.patch("/tickets/{ticket_id}/priority", response_model=TicketDocument)
async def update_ticket_priority(
    ticket_id: str,
    payload: EmployeeTicketPriorityUpdateRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> TicketDocument:
    """Update ticket priority and recompute SLA deadline."""
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
    new_sla = compute_sla_deadline(payload.priority)
    updated = await ticket_repo.update(
        ticket.id,
        TicketUpdate(priority=payload.priority, sla_deadline=new_sla),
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
            action_type="priority_updated",
            ticket_code=ticket.ticket_code,
            details={
                "from_priority": ticket.priority.value,
                "to_priority": payload.priority.value,
                "sla_deadline": new_sla.isoformat(),
            },
        )
    )
    return await _enrich_ticket(updated, user_repo, message_repo)


@router.patch("/tickets/{ticket_id}/tags", response_model=TicketDocument)
async def update_ticket_tags(
    ticket_id: str,
    payload: EmployeeTicketTagsUpdateRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    user_repo: UserRepository = Depends(get_user_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
) -> TicketDocument:
    """Replace ticket tags (lowercased, deduplicated, max 10 tags)."""
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
    cleaned_tags = _clean_tags(payload.tags)
    updated = await ticket_repo.update(
        ticket.id, TicketUpdate(tags=cleaned_tags)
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
            action_type="tags_updated",
            ticket_code=ticket.ticket_code,
            details={"tags": cleaned_tags},
        )
    )
    return await _enrich_ticket(updated, user_repo, message_repo)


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
    user_repo: UserRepository = Depends(get_user_repository),
    audit_repo: AuditRepository = Depends(get_audit_repository),
    translation_service: TranslationService = Depends(get_translation_service),
) -> MessageDocument:
    """Send a customer-visible reply; atomically claims unassigned tickets and translates if needed."""
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
    if (
        ticket.assigned_employee_id is not None
        and ticket.assigned_employee_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ticket.",
        )

    auto_assigned = ticket.assigned_employee_id is None
    if auto_assigned:
        claimed = await ticket_repo.claim_ticket(ticket.id, current_user.id)
        if claimed is None:
            owner_name = await _conflict_owner_name(
                ticket.id, ticket_repo, user_repo
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ticket is already claimed by {owner_name}.",
            )
        ticket = claimed

    if ticket.status in {TicketStatus.OPEN, TicketStatus.ASSIGNED}:
        await ticket_repo.update(
            ticket.id, TicketUpdate(status=TicketStatus.IN_PROGRESS)
        )

    cleaned_text = payload.message_text.strip()
    customer = await user_repo.get_by_id(ticket.customer_id)
    target_language = (
        payload.language
        or (
            customer.preferred_language
            if customer and _is_non_english(customer.preferred_language)
            else None
        )
        or ticket.detected_language
        or "en"
    ).strip()

    translated_text: str | None = None
    if payload.translate_to_customer_language and _is_non_english(target_language):
        try:
            translation = await translation_service.translate(
                text=cleaned_text,
                target_language=target_language,
                source_language="en",
            )
            translated_text = translation.translated_text
        except Exception:
            translated_text = None

    message = await message_repo.create(
        MessageCreate(
            ticket_id=ticket.id,
            sender_role=SenderRole.EMPLOYEE,
            sender_id=current_user.id,
            original_text=cleaned_text,
            translated_text=translated_text,
            language=target_language,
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
                "auto_assigned": auto_assigned,
                "translated": translated_text is not None,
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
    """List internal employee-only notes for any ticket (team visibility)."""
    _ = current_user
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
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
    """List customer/AI/employee messages for any ticket (team visibility/peeking)."""
    _ = current_user
    ticket = await _get_ticket_or_404(ticket_id, ticket_repo)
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

    if payload.translate_to_customer_language and _is_non_english(
        ticket.detected_language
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


@router.post("/ai/transform", response_model=EmployeeAiTransformResponse)
async def transform_agent_text(
    payload: EmployeeAiTransformRequest,
    current_user: UserPublic = Depends(require_employee),
    ticket_repo: TicketRepository = Depends(get_ticket_repository),
    message_repo: MessageRepository = Depends(get_message_repository),
    chat_service: ChatService = Depends(get_chat_service),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> EmployeeAiTransformResponse:
    """AI writing helper (grammar, polite, formal, rephrase, expand, summarize_to_note)."""
    try:
        control.ensure_operation_enabled("chat")
        await control.check_rate_limit(user_id=current_user.id, operation="chat")
    except SarvamRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.message,
        ) from exc
    except SarvamServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI assistant is temporarily unavailable. Please try again shortly.",
        ) from exc

    title: str | None = None
    if payload.mode == "summarize_to_note":
        context_lines = [payload.text.strip()]
        if payload.ticket_id:
            ticket = await _get_ticket_or_404(payload.ticket_id, ticket_repo)
            msgs = await message_repo.list_by_ticket(ticket.id, limit=50)
            transcript = "\n".join(
                f"{m.sender_role.value}: {m.original_text}" for m in msgs[-20:]
            )
            context_lines = [
                f"Ticket {ticket.ticket_code} | Title: {ticket.title} | "
                f"Category: {ticket.category} | Priority: {ticket.priority.value}",
                f"Description: {ticket.description}",
                f"Conversation:\n{transcript}" if transcript else "Conversation: none yet",
                f"Extra focus: {payload.text.strip()}",
            ]
        system_prompt = (
            "Summarize the customer support ticket conversation into a concise internal "
            "agent handoff note. Respond ONLY with valid JSON: "
            '{"title": "short 3-6 word heading", "note": "concise bullet-style or 2-4 sentence summary"}.'
        )
        user_content = "\n".join(context_lines)
    else:
        system_prompt = _TRANSFORM_PROMPTS[payload.mode]
        user_content = payload.text.strip()

    try:
        reply = await chat_service.generate_reply(
            system_prompt=system_prompt,
            history=[ChatMessageInput(role="user", content=user_content)],
        )
    except SarvamRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=exc.message,
        ) from exc
    except SarvamServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI assistant is temporarily unavailable. Please try again shortly.",
        ) from exc

    result_text = reply.content.strip()
    if payload.mode == "summarize_to_note":
        try:
            raw = result_text
            if raw.startswith("```"):
                raw = raw.strip("`").removeprefix("json").strip()
            parsed = json.loads(raw)
            title = str(parsed.get("title") or "Conversation Summary").strip()
            result_text = str(parsed.get("note") or result_text).strip()
        except (json.JSONDecodeError, TypeError, AttributeError):
            title = "Conversation Summary"

    return EmployeeAiTransformResponse(
        result_text=result_text,
        mode=payload.mode,
        title=title,
        model=reply.model,
    )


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
