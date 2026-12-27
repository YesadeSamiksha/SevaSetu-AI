from typing import Any

import pytest
from bson import ObjectId

from app.db.indexes import ensure_indexes
from app.db.serialization import utc_now
from app.models.audit_log import AuditLogCreate
from app.models.message import MessageCreate, SenderRole
from app.models.notification import NotificationCreate
from app.models.ticket import TicketCreate, TicketPriority, TicketStatus, TicketUpdate
from app.models.user import UserCreate, UserUpdate
from app.repositories.audit_repository import AuditRepository
from app.repositories.message_repository import MessageRepository
from app.repositories.notification_repository import NotificationRepository
from app.repositories.ticket_repository import TicketRepository
from app.repositories.user_repository import UserRepository


class FakeInsertResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, field: str, direction: int) -> "FakeCursor":
        self._docs = sorted(
            self._docs,
            key=lambda d: d.get(field),
            reverse=(direction == -1),
        )
        return self

    def limit(self, count: int) -> "FakeCursor":
        self._docs = self._docs[:count]
        return self

    async def to_list(self, length: int) -> list[dict[str, Any]]:
        return self._docs[:length]


class FakeAsyncCollection:
    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []
        self.indexes: list[str] = []

    async def insert_one(self, doc: dict[str, Any]) -> FakeInsertResult:
        oid = ObjectId()
        stored = dict(doc)
        stored["_id"] = oid
        self.docs.append(stored)
        return FakeInsertResult(oid)

    async def find_one(self, query: dict[str, Any]) -> dict[str, Any] | None:
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    async def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        return_document: Any = None,
    ) -> dict[str, Any] | None:
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                for k, v in update.get("$set", {}).items():
                    doc[k] = v
                return dict(doc)
        return None

    def find(self, query: dict[str, Any]) -> FakeCursor:
        matched = [
            dict(doc)
            for doc in self.docs
            if all(doc.get(k) == v for k, v in query.items())
        ]
        return FakeCursor(matched)

    async def create_indexes(self, index_models: list[Any]) -> list[str]:
        names = [m.document["name"] for m in index_models]
        for name in names:
            if name not in self.indexes:
                self.indexes.append(name)
        return names


class FakeAsyncDatabase(dict):
    def __init__(self) -> None:
        super().__init__(
            {
                "users": FakeAsyncCollection(),
                "tickets": FakeAsyncCollection(),
                "messages": FakeAsyncCollection(),
                "notifications": FakeAsyncCollection(),
                "audit_logs": FakeAsyncCollection(),
                "internal_notes": FakeAsyncCollection(),
                "sla_policies": FakeAsyncCollection(),
            }
        )


@pytest.mark.asyncio
async def test_user_repository_crud() -> None:
    repo = UserRepository(FakeAsyncCollection())  # type: ignore[arg-type]
    created = await repo.create(
        UserCreate(
            full_name="Priya Sharma",
            email="Priya@Example.com",
            password_hash="hashed",
        )
    )
    assert created.email == "priya@example.com"
    fetched = await repo.get_by_email("priya@example.com")
    assert fetched is not None and fetched.id == created.id

    updated = await repo.update(created.id, UserUpdate(preferred_language="hi"))
    assert updated is not None and updated.preferred_language == "hi"
    assert await repo.get_by_id("invalid-id") is None


@pytest.mark.asyncio
async def test_ticket_message_notification_audit_repositories() -> None:
    customer_id = str(ObjectId())
    employee_id = str(ObjectId())

    ticket_repo = TicketRepository(FakeAsyncCollection())  # type: ignore[arg-type]
    ticket = await ticket_repo.create(
        TicketCreate(
            ticket_code="#SS-5001",
            customer_id=customer_id,
            assigned_employee_id=employee_id,
            title="Order delay",
            description="Package delayed by 2 days.",
            priority=TicketPriority.HIGH,
            sla_deadline=utc_now(),
        )
    )
    assert await ticket_repo.get_by_code("#SS-5001") is not None
    updated_ticket = await ticket_repo.update(
        ticket.id, TicketUpdate(status=TicketStatus.RESOLVED)
    )
    assert updated_ticket is not None
    assert updated_ticket.status == TicketStatus.RESOLVED
    assert await ticket_repo.get_by_id(str(ObjectId())) is None

    msg_repo = MessageRepository(FakeAsyncCollection())  # type: ignore[arg-type]
    await msg_repo.create(
        MessageCreate(
            ticket_id=ticket.id,
            sender_role=SenderRole.CUSTOMER,
            sender_id=customer_id,
            original_text="Where is my package?",
        )
    )
    assert len(await msg_repo.list_by_ticket(ticket.id)) == 1

    notif_repo = NotificationRepository(FakeAsyncCollection())  # type: ignore[arg-type]
    notif = await notif_repo.create(
        NotificationCreate(user_id=customer_id, message="Ticket updated")
    )
    assert len(await notif_repo.list_by_user(customer_id, unread_only=True)) == 1
    read_notif = await notif_repo.mark_as_read(notif.id)
    assert read_notif is not None and read_notif.is_read is True

    audit_repo = AuditRepository(FakeAsyncCollection())  # type: ignore[arg-type]
    await audit_repo.create(
        AuditLogCreate(
            actor_id=employee_id,
            actor_name="Priya Sharma",
            action_type="ticket_resolved",
            ticket_code="#SS-5001",
        )
    )
    assert len(await audit_repo.list_by_ticket_code("#SS-5001")) == 1


@pytest.mark.asyncio
async def test_ensure_indexes_is_idempotent() -> None:
    db = FakeAsyncDatabase()
    first = await ensure_indexes(db)  # type: ignore[arg-type]
    second = await ensure_indexes(db)  # type: ignore[arg-type]
    assert len(first) == 11
    assert first == second
    assert "idx_users_email_unique" in db["users"].indexes
    assert "idx_tickets_code_unique" in db["tickets"].indexes
    assert "idx_internal_notes_ticket_created" in db["internal_notes"].indexes
    assert "idx_sla_policies_priority_active" in db["sla_policies"].indexes
