from fastapi import HTTPException, status

from app.db.mongodb import db_manager
from app.repositories.audit_repository import AuditRepository
from app.repositories.internal_note_repository import InternalNoteRepository
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.sla_policy_repository import SlaPolicyRepository
from app.repositories.ticket_repository import TicketRepository


def _get_db_or_503():
    try:
        return db_manager.get_database()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is unavailable.",
        ) from exc


def get_ticket_repository() -> TicketRepository:
    """Provide a TicketRepository backed by the active MongoDB database."""
    return TicketRepository(_get_db_or_503()["tickets"])


def get_message_repository() -> MessageRepository:
    """Provide a MessageRepository backed by the active MongoDB database."""
    return MessageRepository(_get_db_or_503()["messages"])


def get_notification_repository() -> NotificationRepository:
    """Provide a NotificationRepository backed by the active MongoDB database."""
    return NotificationRepository(_get_db_or_503()["notifications"])


def get_audit_repository() -> AuditRepository:
    """Provide an AuditRepository backed by the active MongoDB database."""
    return AuditRepository(_get_db_or_503()["audit_logs"])


def get_internal_note_repository() -> InternalNoteRepository:
    """Provide an InternalNoteRepository backed by the active MongoDB database."""
    return InternalNoteRepository(_get_db_or_503()["internal_notes"])


def get_sla_policy_repository() -> SlaPolicyRepository:
    """Provide an SlaPolicyRepository backed by the active MongoDB database."""
    return SlaPolicyRepository(_get_db_or_503()["sla_policies"])
