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
