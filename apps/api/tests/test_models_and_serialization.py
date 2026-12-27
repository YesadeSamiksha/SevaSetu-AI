from datetime import datetime, timedelta, timezone

import pytest
from bson import ObjectId
from pydantic import ValidationError

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.message import MessageChannel, MessageCreate, SenderRole
from app.models.ticket import TicketCreate, TicketPriority, TicketStatus
from app.models.user import UserCreate, UserPublic, UserRole


def test_user_create_valid_and_public_schema_hides_password() -> None:
    user = UserCreate(
        full_name="Aarav Mehta",
        email="aarav@example.com",
        password_hash="hashed-secret",
    )
    assert user.role.value == "customer"

    now = utc_now()
    assert now.tzinfo == timezone.utc

    public = UserPublic(
        id=str(ObjectId()),
        full_name=user.full_name,
        email=user.email,
        role=UserRole.CUSTOMER,
        preferred_language="en",
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    dumped = public.model_dump()
    assert "password_hash" not in dumped


def test_user_create_rejects_invalid_email_and_admin_role() -> None:
    with pytest.raises(ValidationError):
        UserCreate(
            full_name="Aarav Mehta",
            email="not-an-email",
            password_hash="hashed",
        )

    with pytest.raises(ValidationError):
        UserCreate(
            full_name="Vikram Rao",
            email="vikram@example.com",
            password_hash="hashed",
            role="admin",  # type: ignore[arg-type]
        )


def test_ticket_rejects_invalid_priority_and_status() -> None:
    now = utc_now()
    valid = TicketCreate(
        ticket_code="#SS-4821",
        customer_id=str(ObjectId()),
        title="Duplicate charge",
        description="Charged twice for monthly plan.",
        priority=TicketPriority.URGENT,
        status=TicketStatus.IN_PROGRESS,
        sla_deadline=now,
    )
    assert valid.priority == TicketPriority.URGENT

    with pytest.raises(ValidationError):
        TicketCreate(
            ticket_code="#SS-4822",
            customer_id=str(ObjectId()),
            title="Invalid priority",
            description="Test",
            priority="critical",  # type: ignore[arg-type]
            sla_deadline=now,
        )

    with pytest.raises(ValidationError):
        TicketCreate(
            ticket_code="#SS-4823",
            customer_id=str(ObjectId()),
            title="Invalid status",
            description="Test",
            status="archived",  # type: ignore[arg-type]
            sla_deadline=now,
        )


def test_message_enums_and_object_id_serialization() -> None:
    msg = MessageCreate(
        ticket_id=str(ObjectId()),
        sender_role=SenderRole.AI,
        original_text="Auto-drafted reply",
        channel=MessageChannel.CHAT,
    )
    assert msg.sender_id is None

    oid = ObjectId()
    nested_oid = ObjectId()
    serialized = serialize_document(
        {
            "_id": oid,
            "customer_id": nested_oid,
            "title": "Sample",
        }
    )
    assert serialized == {
        "id": str(oid),
        "customer_id": str(nested_oid),
        "title": "Sample",
    }
    assert to_object_id(str(oid)) == oid

    with pytest.raises(ValueError):
        to_object_id("not-a-valid-object-id")


def test_serialize_document_normalizes_datetimes_to_utc() -> None:
    oid = ObjectId()
    naive_dt = datetime(2026, 12, 27, 9, 9, 0)
    ist_tz = timezone(timedelta(hours=5, minutes=30))
    ist_dt = datetime(2026, 12, 27, 14, 39, 0, tzinfo=ist_tz)

    serialized = serialize_document(
        {
            "_id": oid,
            "naive_created_at": naive_dt,
            "ist_created_at": ist_dt,
        }
    )
    assert serialized is not None
    assert serialized["naive_created_at"] == datetime(
        2026, 12, 27, 9, 9, 0, tzinfo=timezone.utc
    )
    assert serialized["ist_created_at"] == datetime(
        2026, 12, 27, 9, 9, 0, tzinfo=timezone.utc
    )
