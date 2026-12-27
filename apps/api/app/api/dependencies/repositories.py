from fastapi import HTTPException, status

from app.db.mongodb import db_manager
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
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
