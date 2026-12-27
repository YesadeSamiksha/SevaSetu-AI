from pymongo import ASCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.sla_policy import (
    SlaPolicyCreate,
    SlaPolicyDocument,
    SlaPolicyUpdate,
)
from app.models.ticket import TicketPriority


class SlaPolicyRepository:
    """Async repository for `sla_policies` collection operations."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(self, payload: SlaPolicyCreate) -> SlaPolicyDocument:
        now = utc_now()
        doc = {
            "priority": payload.priority.value,
            "first_response_minutes": payload.first_response_minutes,
            "resolution_minutes": payload.resolution_minutes,
            "is_active": payload.is_active,
            "created_at": now,
            "updated_at": now,
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        return SlaPolicyDocument.model_validate(serialize_document(doc))

    async def get_by_id(self, policy_id: str) -> SlaPolicyDocument | None:
        try:
            oid = to_object_id(policy_id)
        except ValueError:
            return None
        doc = await self._collection.find_one({"_id": oid})
        serialized = serialize_document(doc)
        return (
            SlaPolicyDocument.model_validate(serialized)
            if serialized
            else None
        )

    async def get_active_by_priority(
        self, priority: TicketPriority
    ) -> SlaPolicyDocument | None:
        doc = await self._collection.find_one(
            {"priority": priority.value, "is_active": True}
        )
        serialized = serialize_document(doc)
        return (
            SlaPolicyDocument.model_validate(serialized)
            if serialized
            else None
        )

    async def list_all(self, limit: int = 50) -> list[SlaPolicyDocument]:
        cursor = (
            self._collection.find({}).sort("priority", ASCENDING).limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            SlaPolicyDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def update(
        self, policy_id: str, payload: SlaPolicyUpdate
    ) -> SlaPolicyDocument | None:
        try:
            oid = to_object_id(policy_id)
        except ValueError:
            return None
        updates = payload.model_dump(exclude_none=True)
        if not updates:
            return await self.get_by_id(policy_id)
        updates["updated_at"] = utc_now()
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": updates},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return (
            SlaPolicyDocument.model_validate(serialized)
            if serialized
            else None
        )
