import asyncio
import logging
from dataclasses import dataclass

from app.db.serialization import utc_now

logger = logging.getLogger(__name__)
_ASSIGNMENT_LOCK = asyncio.Lock()
from app.models.audit_log import AuditLogCreate
from app.models.notification import NotificationCreate
from app.models.ticket import TicketDocument, TicketPriority, TicketStatus, TicketUpdate
from app.models.user import UserPublic, UserRole
from app.repositories.audit_repository import AuditRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository

_ACTIVE_STATUSES = (
    TicketStatus.OPEN,
    TicketStatus.ASSIGNED,
    TicketStatus.IN_PROGRESS,
    TicketStatus.PENDING,
)


@dataclass(frozen=True)
class AssignmentWeights:
    """Configurable deterministic scoring weights for employee routing."""

    department_match: float = 40.0
    skill_match: float = 50.0
    qualification_match: float = 25.0
    language_match: float = 35.0
    workload_balance: float = 20.0
    urgent_headroom: float = 10.0


_PROFICIENCY_BONUS: dict[str, float] = {
    "native": 15.0,
    "fluent": 10.0,
    "intermediate": 5.0,
}


def _base_lang(code: str) -> str:
    return code.strip().lower().split("-")[0]


def is_employee_eligible(
    *,
    employee: UserPublic,
    active_count: int,
    ticket: TicketDocument,
) -> tuple[bool, str | None]:
    """Check mandatory eligibility rules before ranking."""
    if not employee.is_active:
        return False, "inactive"
    if not employee.is_available:
        return False, "unavailable"
    if active_count >= employee.max_capacity:
        return False, "at_capacity"

    emp_quals = {q.strip().lower() for q in employee.qualifications if q.strip()}
    needed_quals = {
        q.strip().lower() for q in ticket.required_qualifications if q.strip()
    }
    if needed_quals and not needed_quals.issubset(emp_quals):
        return False, "missing_mandatory_qualification"

    emp_skills = {s.strip().lower() for s in employee.skills if s.strip()}
    needed_skills = {
        s.strip().lower() for s in ticket.required_skills if s.strip()
    }
    if needed_skills and not (emp_skills & needed_skills):
        return False, "missing_required_skill"

    return True, None


def _has_language_match(employee: UserPublic, ticket: TicketDocument) -> bool:
    ticket_lang = _base_lang(ticket.detected_language)
    emp_langs = {_base_lang(lang) for lang in employee.languages} | {
        _base_lang(employee.preferred_language)
    }
    return ticket_lang in emp_langs


def score_employee(
    *,
    employee: UserPublic,
    active_count: int,
    ticket: TicketDocument,
    weights: AssignmentWeights = AssignmentWeights(),
) -> float | None:
    """Score an eligible employee deterministically; return None if ineligible."""
    eligible, _ = is_employee_eligible(
        employee=employee, active_count=active_count, ticket=ticket
    )
    if not eligible:
        return None

    score = 0.0
    emp_dept = employee.department.strip().lower()
    ticket_dept = ticket.department.strip().lower()
    if ticket_dept and emp_dept == ticket_dept:
        score += weights.department_match

    emp_skills = {s.strip().lower() for s in employee.skills if s.strip()}
    needed_skills = {
        s.strip().lower() for s in ticket.required_skills if s.strip()
    } | {ticket.category.strip().lower()}
    if emp_skills & needed_skills:
        score += weights.skill_match * len(emp_skills & needed_skills)

    emp_quals = {q.strip().lower() for q in employee.qualifications if q.strip()}
    needed_quals = {
        q.strip().lower() for q in ticket.required_qualifications if q.strip()
    }
    if emp_quals & needed_quals:
        score += weights.qualification_match * len(emp_quals & needed_quals)

    ticket_lang = _base_lang(ticket.detected_language)
    emp_langs = {_base_lang(lang) for lang in employee.languages} | {
        _base_lang(employee.preferred_language)
    }
    if ticket_lang in emp_langs:
        score += weights.language_match
        prof = str(employee.language_proficiency.get(ticket_lang, "")).strip().lower()
        score += _PROFICIENCY_BONUS.get(prof, 0.0)

    capacity_ratio = max(0.0, 1.0 - (active_count / max(1, employee.max_capacity)))
    score += weights.workload_balance * capacity_ratio

    if ticket.priority in {TicketPriority.URGENT, TicketPriority.HIGH}:
        if active_count < (employee.max_capacity * 0.7):
            score += weights.urgent_headroom

    return round(score, 4)


class AssignmentEngine:
    """Deterministic backend ticket assignment engine."""

    def __init__(
        self,
        user_repo: UserRepository,
        ticket_repo: TicketRepository,
        notification_repo: NotificationRepository,
        audit_repo: AuditRepository | None = None,
        weights: AssignmentWeights = AssignmentWeights(),
    ) -> None:
        self._user_repo = user_repo
        self._ticket_repo = ticket_repo
        self._notification_repo = notification_repo
        self._audit_repo = audit_repo
        self._weights = weights

    async def _safe_notify(self, payload: NotificationCreate) -> None:
        try:
            await self._notification_repo.create(payload)
        except Exception as exc:
            logger.warning("assignment_notification_failed reason=%s", type(exc).__name__)

    async def auto_assign(self, ticket: TicketDocument) -> TicketDocument:
        """Assign ticket to the highest-scoring eligible employee, or mark unassigned."""
        async with _ASSIGNMENT_LOCK:
            current = (
                await self._ticket_repo.get_by_id(ticket.id)
                if hasattr(self._ticket_repo, "get_by_id")
                else ticket
            ) or ticket
            if current.assigned_employee_id is not None:
                return current

            candidates = await self._user_repo.list_by_role(UserRole.EMPLOYEE, limit=100)
            lang_matched: list[tuple[float, int, UserPublic]] = []
            fallback_eligible: list[tuple[float, int, UserPublic]] = []

            for emp in candidates:
                active_count = 0
                for st in _ACTIVE_STATUSES:
                    active_count += await self._ticket_repo.count_all(
                        assigned_employee_id=emp.id,
                        status=st,
                    )
                s = score_employee(
                    employee=emp,
                    active_count=active_count,
                    ticket=current,
                    weights=self._weights,
                )
                if s is not None:
                    if _has_language_match(emp, current):
                        lang_matched.append((s, active_count, emp))
                    else:
                        fallback_eligible.append((s, active_count, emp))

            scored = lang_matched if lang_matched else fallback_eligible
            used_language_fallback = not lang_matched and bool(fallback_eligible)

            if not scored:
                reason = "No eligible active employee available meeting skills, qualifications, and capacity."
                updated = await self._ticket_repo.update(
                    current.id,
                    TicketUpdate(
                        assignment_status="unassigned",
                        assignment_reason=reason,
                    ),
                )
                return updated or current

            scored.sort(key=lambda item: (-item[0], item[1], item[2].id))
            best_score, best_load, best_emp = scored[0]
            lang_note = "language_fallback" if used_language_fallback else f"lang={current.detected_language}"
            reason = (
                f"Auto-assigned to {best_emp.full_name} (score={best_score}, "
                f"active_load={best_load}/{best_emp.max_capacity}, "
                f"category={current.category}, {lang_note})."
            )
            history_entry = {
                "employee_id": best_emp.id,
                "employee_name": best_emp.full_name,
                "reason": reason,
                "assigned_at": utc_now().isoformat(),
            }
            updated = await self._ticket_repo.update(
                current.id,
                TicketUpdate(
                    assigned_employee_id=best_emp.id,
                    status=TicketStatus.ASSIGNED,
                    assignment_status="assigned",
                    assignment_reason=reason,
                    assignment_history=[*current.assignment_history, history_entry],
                ),
            )
            final_ticket = updated or current

        await self._safe_notify(
            NotificationCreate(
                user_id=best_emp.id,
                message=(
                    f"New {final_ticket.priority.value} ticket "
                    f"{final_ticket.ticket_code} auto-assigned: {final_ticket.title}"
                ),
                notification_type="ticket_assigned",
            )
        )
        await self._safe_notify(
            NotificationCreate(
                user_id=final_ticket.customer_id,
                message=(
                    f"Your ticket {final_ticket.ticket_code} has been assigned to "
                    f"{best_emp.full_name}."
                ),
                notification_type="ticket_assigned",
            )
        )
        if self._audit_repo is not None:
            await self._audit_repo.create(
                AuditLogCreate(
                    actor_id=best_emp.id,
                    actor_name="AssignmentEngine",
                    action_type="ticket_auto_assigned",
                    ticket_code=final_ticket.ticket_code,
                    details={"reason": reason, "score": best_score},
                )
            )
        return final_ticket
