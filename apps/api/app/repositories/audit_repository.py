from datetime import datetime

from pymongo import DESCENDING
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, utc_now
from app.models.audit_log import AuditLogCreate, AuditLogDocument


class AuditRepository:
    """Async repository for immutable `audit_logs` collection operations."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(self, payload: AuditLogCreate) -> AuditLogDocument:
        doc = {
            "actor_id": payload.actor_id,
            "actor_name": payload.actor_name,
            "action_type": payload.action_type,
            "ticket_code": payload.ticket_code,
            "details": payload.details,
            "created_at": utc_now(),
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        return AuditLogDocument.model_validate(serialize_document(doc))

    async def list_by_actor(
        self, actor_id: str, limit: int = 50
    ) -> list[AuditLogDocument]:
        cursor = (
            self._collection.find({"actor_id": actor_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            AuditLogDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def list_by_ticket_code(
        self, ticket_code: str, limit: int = 50
    ) -> list[AuditLogDocument]:
        cursor = (
            self._collection.find({"ticket_code": ticket_code})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            AuditLogDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    @staticmethod
    def _build_audit_filter(
        actor_id: str | None = None,
        action_type: str | None = None,
        ticket_code: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> dict[str, object]:
        query: dict[str, object] = {}
        if actor_id and actor_id.strip():
            query["actor_id"] = actor_id.strip()
        if action_type and action_type.strip():
            query["action_type"] = action_type.strip()
        if ticket_code and ticket_code.strip():
            query["ticket_code"] = ticket_code.strip()
        if start_date is not None or end_date is not None:
            created_range: dict[str, datetime] = {}
            if start_date is not None:
                created_range["$gte"] = start_date
            if end_date is not None:
                created_range["$lte"] = end_date
            query["created_at"] = created_range
        return query

    async def list_logs(
        self,
        actor_id: str | None = None,
        action_type: str | None = None,
        ticket_code: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[AuditLogDocument]:
        query = self._build_audit_filter(
            actor_id=actor_id,
            action_type=action_type,
            ticket_code=ticket_code,
            start_date=start_date,
            end_date=end_date,
        )
        cursor = (
            self._collection.find(query)
            .sort("created_at", DESCENDING)
            .skip(skip)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            AuditLogDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def count_logs(
        self,
        actor_id: str | None = None,
        action_type: str | None = None,
        ticket_code: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> int:
        query = self._build_audit_filter(
            actor_id=actor_id,
            action_type=action_type,
            ticket_code=ticket_code,
            start_date=start_date,
            end_date=end_date,
        )
        return int(await self._collection.count_documents(query))
