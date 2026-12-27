from pymongo import ASCENDING
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, utc_now
from app.models.message import MessageCreate, MessageDocument


class MessageRepository:
    """Async repository for `messages` collection operations."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(self, payload: MessageCreate) -> MessageDocument:
        doc = {
            "ticket_id": payload.ticket_id,
            "sender_role": payload.sender_role.value,
            "sender_id": payload.sender_id,
            "original_text": payload.original_text,
            "translated_text": payload.translated_text,
            "language": payload.language,
            "channel": payload.channel.value,
            "created_at": utc_now(),
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        return MessageDocument.model_validate(serialize_document(doc))

    async def list_by_ticket(
        self, ticket_id: str, limit: int = 100
    ) -> list[MessageDocument]:
        cursor = (
            self._collection.find({"ticket_id": ticket_id})
            .sort("created_at", ASCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            MessageDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]
