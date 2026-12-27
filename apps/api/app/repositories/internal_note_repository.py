from pymongo import DESCENDING
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, utc_now
from app.models.internal_note import InternalNoteCreate, InternalNoteDocument


class InternalNoteRepository:
    """Async repository for employee-only `internal_notes` collection."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(
        self, payload: InternalNoteCreate
    ) -> InternalNoteDocument:
        doc = {
            "ticket_id": payload.ticket_id,
            "author_id": payload.author_id,
            "author_name": payload.author_name,
            "note_text": payload.note_text,
            "created_at": utc_now(),
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        return InternalNoteDocument.model_validate(serialize_document(doc))

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[InternalNoteDocument]:
        cursor = (
            self._collection.find({"ticket_id": ticket_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            InternalNoteDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]
