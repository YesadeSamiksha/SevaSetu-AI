from typing import Any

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

    async def get_summaries_by_tickets(
        self, ticket_ids: list[str]
    ) -> dict[str, dict[str, Any]]:
        """Batch-aggregate message count, last message preview/sender, and AI presence."""
        unique_ids = [tid for tid in set(ticket_ids) if tid]
        if not unique_ids:
            return {}
        pipeline: list[dict[str, Any]] = [
            {"$match": {"ticket_id": {"$in": unique_ids}}},
            {"$sort": {"created_at": ASCENDING}},
            {
                "$group": {
                    "_id": "$ticket_id",
                    "count": {"$sum": 1},
                    "last_text": {"$last": "$original_text"},
                    "last_sender": {"$last": "$sender_role"},
                    "has_ai": {
                        "$max": {
                            "$cond": [{"$eq": ["$sender_role", "ai"]}, 1, 0]
                        }
                    },
                }
            },
        ]
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=len(unique_ids))
        summaries: dict[str, dict[str, Any]] = {}
        for row in rows:
            tid = str(row["_id"])
            last_text = str(row.get("last_text") or "").strip()
            summaries[tid] = {
                "count": int(row.get("count") or 0),
                "last_message_preview": last_text[:120] if last_text else None,
                "last_message_sender": row.get("last_sender"),
                "has_ai": bool(row.get("has_ai")),
            }
        return summaries
