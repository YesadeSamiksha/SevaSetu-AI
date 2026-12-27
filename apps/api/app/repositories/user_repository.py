from pymongo import ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.user import UserCreate, UserInDB, UserPublic, UserRole, UserUpdate


class UserRepository:
    """Async repository for `users` collection operations."""

    def __init__(self, collection: AsyncCollection) -> None:
        self._collection = collection

    async def create(self, payload: UserCreate) -> UserInDB:
        now = utc_now()
        doc = {
            "full_name": payload.full_name,
            "email": payload.email.lower(),
            "password_hash": payload.password_hash,
            "role": payload.role.value,
            "preferred_language": payload.preferred_language,
            "is_active": payload.is_active,
            "created_at": now,
            "updated_at": now,
        }
        result = await self._collection.insert_one(doc)
        doc["_id"] = result.inserted_id
        serialized = serialize_document(doc)
        return UserInDB.model_validate(serialized)

    async def get_by_id(self, user_id: str) -> UserInDB | None:
        try:
            oid = to_object_id(user_id)
        except ValueError:
            return None
        doc = await self._collection.find_one({"_id": oid})
        serialized = serialize_document(doc)
        return UserInDB.model_validate(serialized) if serialized else None

    async def get_by_email(self, email: str) -> UserInDB | None:
        doc = await self._collection.find_one({"email": email.lower()})
        serialized = serialize_document(doc)
        return UserInDB.model_validate(serialized) if serialized else None

    async def update(self, user_id: str, payload: UserUpdate) -> UserInDB | None:
        try:
            oid = to_object_id(user_id)
        except ValueError:
            return None
        updates = payload.model_dump(exclude_none=True)
        if not updates:
            return await self.get_by_id(user_id)
        updates["updated_at"] = utc_now()
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": updates},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return UserInDB.model_validate(serialized) if serialized else None

    async def list_by_role(
        self, role: UserRole, limit: int = 50
    ) -> list[UserPublic]:
        cursor = self._collection.find({"role": role.value}).limit(limit)
        docs = await cursor.to_list(length=limit)
        return [
            UserPublic.model_validate(serialize_document(doc)) for doc in docs
        ]
