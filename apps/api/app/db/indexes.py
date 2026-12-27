import logging

from pymongo import ASCENDING, DESCENDING, IndexModel
from pymongo.asynchronous.database import AsyncDatabase

logger = logging.getLogger(__name__)


async def ensure_indexes(database: AsyncDatabase) -> list[str]:
    """Create all required MongoDB indexes idempotently."""
    created: list[str] = []

    users_indexes = [
        IndexModel(
            [("email", ASCENDING)],
            unique=True,
            name="idx_users_email_unique",
        )
    ]
    created.extend(await database["users"].create_indexes(users_indexes))

    tickets_indexes = [
        IndexModel(
            [("ticket_code", ASCENDING)],
            unique=True,
            name="idx_tickets_code_unique",
        ),
        IndexModel(
            [("customer_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_tickets_customer_created",
        ),
        IndexModel(
            [("assigned_employee_id", ASCENDING), ("status", ASCENDING)],
            name="idx_tickets_employee_status",
        ),
        IndexModel(
            [("status", ASCENDING), ("sla_deadline", ASCENDING)],
            name="idx_tickets_status_sla",
        ),
    ]
    created.extend(await database["tickets"].create_indexes(tickets_indexes))

    messages_indexes = [
        IndexModel(
            [("ticket_id", ASCENDING), ("created_at", ASCENDING)],
            name="idx_messages_ticket_created",
        )
    ]
    created.extend(await database["messages"].create_indexes(messages_indexes))

    notifications_indexes = [
        IndexModel(
            [
                ("user_id", ASCENDING),
                ("is_read", ASCENDING),
                ("created_at", DESCENDING),
            ],
            name="idx_notifications_user_read_created",
        )
    ]
    created.extend(
        await database["notifications"].create_indexes(notifications_indexes)
    )

    audit_indexes = [
        IndexModel(
            [("actor_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_audit_actor_created",
        ),
        IndexModel(
            [("ticket_code", ASCENDING), ("created_at", DESCENDING)],
            name="idx_audit_ticket_created",
        ),
    ]
    created.extend(await database["audit_logs"].create_indexes(audit_indexes))

    internal_notes_indexes = [
        IndexModel(
            [("ticket_id", ASCENDING), ("created_at", DESCENDING)],
            name="idx_internal_notes_ticket_created",
        )
    ]
    created.extend(
        await database["internal_notes"].create_indexes(internal_notes_indexes)
    )

    sla_indexes = [
        IndexModel(
            [("priority", ASCENDING), ("is_active", ASCENDING)],
            name="idx_sla_policies_priority_active",
        )
    ]
    created.extend(await database["sla_policies"].create_indexes(sla_indexes))

    logger.info("Ensured %d MongoDB indexes across 7 collections.", len(created))
    return created
