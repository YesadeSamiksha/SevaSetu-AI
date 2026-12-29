import re

from pymongo import ASCENDING, ReturnDocument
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
            "spoken_language": payload.spoken_language,
            "phone": payload.phone,
            "is_active": payload.is_active,
            "department": payload.department,
            "skills": payload.skills,
            "qualifications": payload.qualifications,
            "experience_years": payload.experience_years,
            "languages": payload.languages,
            "language_proficiency": payload.language_proficiency,
            "is_available": payload.is_available,
            "max_capacity": payload.max_capacity,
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

    async def get_by_ids(self, user_ids: list[str]) -> dict[str, UserInDB]:
        oids = []
        for uid in set(user_ids):
            if not uid:
                continue
            try:
                oids.append(to_object_id(uid))
            except ValueError:
                continue
        if not oids:
            return {}
        cursor = self._collection.find({"_id": {"$in": oids}})
        docs = await cursor.to_list(length=len(oids))
        result: dict[str, UserInDB] = {}
        for doc in docs:
            serialized = serialize_document(doc)
            if serialized:
                user = UserInDB.model_validate(serialized)
                result[user.id] = user
        return result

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

    @staticmethod
    def _build_user_filter(
        role: UserRole | None = None,
        search: str | None = None,
        is_active: bool | None = None,
    ) -> dict[str, object]:
        query: dict[str, object] = {}
        if role is not None:
            query["role"] = role.value
        if is_active is not None:
            query["is_active"] = is_active
        if search and search.strip():
            escaped = re.escape(search.strip())
            regex = {"$regex": escaped, "$options": "i"}
            query["$or"] = [{"full_name": regex}, {"email": regex}]
        return query

    async def search_users(
        self,
        role: UserRole | None = None,
        search: str | None = None,
        is_active: bool | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[UserPublic]:
        query = self._build_user_filter(role=role, search=search, is_active=is_active)
        cursor = (
            self._collection.find(query)
            .sort("full_name", ASCENDING)
            .skip(skip)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            UserPublic.model_validate(serialize_document(doc)) for doc in docs
        ]

    async def count_users(
        self,
        role: UserRole | None = None,
        search: str | None = None,
        is_active: bool | None = None,
    ) -> int:
        query = self._build_user_filter(role=role, search=search, is_active=is_active)
        return int(await self._collection.count_documents(query))
