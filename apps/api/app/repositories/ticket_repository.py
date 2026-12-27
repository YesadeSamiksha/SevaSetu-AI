from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.ticket import (
    TicketCreate,
    TicketDocument,
    TicketStatus,
    TicketUpdate,
)


class TicketRepository:
    """Async repository for `tickets` collection operations."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(self, payload: TicketCreate) -> TicketDocument:
        now = utc_now()
        doc = {
            "ticket_code": payload.ticket_code,
            "customer_id": payload.customer_id,
            "assigned_employee_id": payload.assigned_employee_id,
            "order_ref": payload.order_ref,
            "title": payload.title,
            "description": payload.description,
            "detected_language": payload.detected_language,
            "category": payload.category,
            "priority": payload.priority.value,
            "status": payload.status.value,
            "sla_deadline": payload.sla_deadline,
            "ai_summary": payload.ai_summary,
            "suggested_policy": payload.suggested_policy,
            "suggested_reply": payload.suggested_reply,
            "confidence_score": payload.confidence_score,
            "created_at": now,
            "updated_at": now,
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        return TicketDocument.model_validate(serialize_document(doc))

    async def get_by_id(self, ticket_id: str) -> TicketDocument | None:
        try:
            oid = to_object_id(ticket_id)
        except ValueError:
            return None
        doc = await self._collection.find_one({"_id": oid})
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    async def get_by_code(self, ticket_code: str) -> TicketDocument | None:
        doc = await self._collection.find_one({"ticket_code": ticket_code})
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    async def list_by_customer(
        self,
        customer_id: str,
        status: TicketStatus | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        query: dict[str, object] = {"customer_id": customer_id}
        if status is not None:
            query["status"] = status.value
        cursor = (
            self._collection.find(query)
            .sort("created_at", DESCENDING)
            .skip(skip)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            TicketDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def count_by_customer(
        self, customer_id: str, status: TicketStatus | None = None
    ) -> int:
        query: dict[str, object] = {"customer_id": customer_id}
        if status is not None:
            query["status"] = status.value
        return int(await self._collection.count_documents(query))

    async def list_by_employee(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        limit: int = 50,
    ) -> list[TicketDocument]:
        query: dict[str, str] = {"assigned_employee_id": employee_id}
        if status is not None:
            query["status"] = status.value
        cursor = (
            self._collection.find(query)
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            TicketDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def update(
        self, ticket_id: str, payload: TicketUpdate
    ) -> TicketDocument | None:
        try:
            oid = to_object_id(ticket_id)
        except ValueError:
            return None
        updates = payload.model_dump(exclude_none=True, mode="json")
        if not updates:
            return await self.get_by_id(ticket_id)
        updates["updated_at"] = utc_now()
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": updates},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None
