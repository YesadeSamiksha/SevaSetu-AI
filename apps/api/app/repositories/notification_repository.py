from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.notification import NotificationCreate, NotificationDocument


class NotificationRepository:
    """Async repository for `notifications` collection operations."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(self, payload: NotificationCreate) -> NotificationDocument:
        doc = {
            "user_id": payload.user_id,
            "message": payload.message,
            "notification_type": payload.notification_type,
            "is_read": payload.is_read,
            "created_at": utc_now(),
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        return NotificationDocument.model_validate(serialize_document(doc))

    async def list_by_user(
        self, user_id: str, unread_only: bool = False, limit: int = 50
    ) -> list[NotificationDocument]:
        query: dict[str, object] = {"user_id": user_id}
        if unread_only:
            query["is_read"] = False
        cursor = (
            self._collection.find(query)
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            NotificationDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def get_by_id(
        self, notification_id: str
    ) -> NotificationDocument | None:
        try:
            oid = to_object_id(notification_id)
        except ValueError:
            return None
        doc = await self._collection.find_one({"_id": oid})
        serialized = serialize_document(doc)
        return (
            NotificationDocument.model_validate(serialized)
            if serialized
            else None
        )

    async def mark_as_read(
        self, notification_id: str
    ) -> NotificationDocument | None:
        try:
            oid = to_object_id(notification_id)
        except ValueError:
            return None
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": {"is_read": True}},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return (
            NotificationDocument.model_validate(serialized)
            if serialized
            else None
        )
