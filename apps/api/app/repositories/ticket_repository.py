import re
from datetime import datetime
from typing import Any, Literal

from pymongo import DESCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.ticket import (
    TicketCreate,
    TicketDocument,
    TicketPriority,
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
            "classification_source": payload.classification_source,
            "department": payload.department,
            "required_skills": payload.required_skills,
            "required_qualifications": payload.required_qualifications,
            "assignment_status": payload.assignment_status,
            "assignment_reason": payload.assignment_reason,
            "assignment_history": payload.assignment_history,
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

    @staticmethod
    def _build_admin_filter(
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> dict[str, object]:
        query: dict[str, object] = {}
        if status is not None:
            query["status"] = status.value
        if priority is not None:
            query["priority"] = priority.value
        if category and category.strip():
            query["category"] = category.strip()
        if assigned_employee_id and assigned_employee_id.strip():
            query["assigned_employee_id"] = assigned_employee_id.strip()
        if customer_id and customer_id.strip():
            query["customer_id"] = customer_id.strip()
        if ticket_code and ticket_code.strip():
            query["ticket_code"] = {
                "$regex": re.escape(ticket_code.strip()),
                "$options": "i",
            }
        return query

    async def list_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        query = self._build_admin_filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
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

    async def count_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> int:
        query = self._build_admin_filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
        return int(await self._collection.count_documents(query))

    async def unassign(self, ticket_id: str) -> TicketDocument | None:
        try:
            oid = to_object_id(ticket_id)
        except ValueError:
            return None
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": {"assigned_employee_id": None, "status": TicketStatus.OPEN.value, "updated_at": utc_now()}},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    async def get_trends_aggregation(
        self,
        granularity: Literal["daily", "weekly"],
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        match_stage: dict[str, Any] = {}
        if start_date is not None or end_date is not None:
            created_range: dict[str, datetime] = {}
            if start_date is not None:
                created_range["$gte"] = start_date
            if end_date is not None:
                created_range["$lte"] = end_date
            match_stage["created_at"] = created_range

        date_format = "%Y-%m-%d" if granularity == "daily" else "%Y-W%V"
        pipeline: list[dict[str, Any]] = []
        if match_stage:
            pipeline.append({"$match": match_stage})
        pipeline.extend(
            [
                {
                    "$group": {
                        "_id": {
                            "$dateToString": {
                                "format": date_format,
                                "date": "$created_at",
                            }
                        },
                        "count": {"$sum": 1},
                    }
                },
                {"$sort": {"_id": 1}},
            ]
        )
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=365)
        return [{"period": r["_id"], "count": int(r["count"])} for r in rows]

    async def get_category_aggregation(self) -> list[dict[str, Any]]:
        pipeline: list[dict[str, Any]] = [
            {
                "$group": {
                    "_id": {"$ifNull": ["$category", "uncategorized"]},
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"count": -1}},
        ]
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=100)
        return [
            {
                "category": (r["_id"] or "uncategorized"),
                "count": int(r["count"]),
            }
            for r in rows
        ]

    async def get_by_code(self, ticket_code: str) -> TicketDocument | None:
        doc = await self._collection.find_one({"ticket_code": ticket_code})
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    @staticmethod
    def _build_admin_filter(
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> dict[str, object]:
        query: dict[str, object] = {}
        if status is not None:
            query["status"] = status.value
        if priority is not None:
            query["priority"] = priority.value
        if category and category.strip():
            query["category"] = category.strip()
        if assigned_employee_id and assigned_employee_id.strip():
            query["assigned_employee_id"] = assigned_employee_id.strip()
        if customer_id and customer_id.strip():
            query["customer_id"] = customer_id.strip()
        if ticket_code and ticket_code.strip():
            query["ticket_code"] = {
                "$regex": re.escape(ticket_code.strip()),
                "$options": "i",
            }
        return query

    async def list_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        query = self._build_admin_filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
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

    async def count_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> int:
        query = self._build_admin_filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
        return int(await self._collection.count_documents(query))

    async def unassign(self, ticket_id: str) -> TicketDocument | None:
        try:
            oid = to_object_id(ticket_id)
        except ValueError:
            return None
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": {"assigned_employee_id": None, "status": TicketStatus.OPEN.value, "updated_at": utc_now()}},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    async def get_trends_aggregation(
        self,
        granularity: Literal["daily", "weekly"],
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        match_stage: dict[str, Any] = {}
        if start_date is not None or end_date is not None:
            created_range: dict[str, datetime] = {}
            if start_date is not None:
                created_range["$gte"] = start_date
            if end_date is not None:
                created_range["$lte"] = end_date
            match_stage["created_at"] = created_range

        date_format = "%Y-%m-%d" if granularity == "daily" else "%Y-W%V"
        pipeline: list[dict[str, Any]] = []
        if match_stage:
            pipeline.append({"$match": match_stage})
        pipeline.extend(
            [
                {
                    "$group": {
                        "_id": {
                            "$dateToString": {
                                "format": date_format,
                                "date": "$created_at",
                            }
                        },
                        "count": {"$sum": 1},
                    }
                },
                {"$sort": {"_id": 1}},
            ]
        )
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=365)
        return [{"period": r["_id"], "count": int(r["count"])} for r in rows]

    async def get_category_aggregation(self) -> list[dict[str, Any]]:
        pipeline: list[dict[str, Any]] = [
            {
                "$group": {
                    "_id": {"$ifNull": ["$category", "uncategorized"]},
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"count": -1}},
        ]
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=100)
        return [
            {
                "category": (r["_id"] or "uncategorized"),
                "count": int(r["count"]),
            }
            for r in rows
        ]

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
        priority: TicketPriority | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        query: dict[str, object] = {"assigned_employee_id": employee_id}
        if status is not None:
            query["status"] = status.value
        if priority is not None:
            query["priority"] = priority.value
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

    async def count_by_employee(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
    ) -> int:
        query: dict[str, object] = {"assigned_employee_id": employee_id}
        if status is not None:
            query["status"] = status.value
        if priority is not None:
            query["priority"] = priority.value
        return int(await self._collection.count_documents(query))

    async def list_employee_queue(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        include_unassigned: bool = True,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        if not include_unassigned:
            return await self.list_by_employee(
                employee_id=employee_id,
                status=status,
                priority=priority,
                skip=skip,
                limit=limit,
            )
        if status is not None:
            query: dict[str, object] = {
                "status": status.value,
                "$or": (
                    [
                        {"assigned_employee_id": employee_id},
                        {"assigned_employee_id": None},
                    ]
                    if status == TicketStatus.OPEN
                    else [{"assigned_employee_id": employee_id}]
                ),
            }
        else:
            query = {
                "$or": [
                    {"assigned_employee_id": employee_id},
                    {
                        "assigned_employee_id": None,
                        "status": TicketStatus.OPEN.value,
                    },
                ]
            }
        if priority is not None:
            query["priority"] = priority.value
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

    async def count_employee_queue(
        self,
        employee_id: str,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        include_unassigned: bool = True,
    ) -> int:
        if not include_unassigned:
            return await self.count_by_employee(
                employee_id=employee_id,
                status=status,
                priority=priority,
            )
        if status is not None:
            query: dict[str, object] = {
                "status": status.value,
                "$or": (
                    [
                        {"assigned_employee_id": employee_id},
                        {"assigned_employee_id": None},
                    ]
                    if status == TicketStatus.OPEN
                    else [{"assigned_employee_id": employee_id}]
                ),
            }
        else:
            query = {
                "$or": [
                    {"assigned_employee_id": employee_id},
                    {
                        "assigned_employee_id": None,
                        "status": TicketStatus.OPEN.value,
                    },
                ]
            }
        if priority is not None:
            query["priority"] = priority.value
        return int(await self._collection.count_documents(query))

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

    @staticmethod
    def _build_admin_filter(
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> dict[str, object]:
        query: dict[str, object] = {}
        if status is not None:
            query["status"] = status.value
        if priority is not None:
            query["priority"] = priority.value
        if category and category.strip():
            query["category"] = category.strip()
        if assigned_employee_id and assigned_employee_id.strip():
            query["assigned_employee_id"] = assigned_employee_id.strip()
        if customer_id and customer_id.strip():
            query["customer_id"] = customer_id.strip()
        if ticket_code and ticket_code.strip():
            query["ticket_code"] = {
                "$regex": re.escape(ticket_code.strip()),
                "$options": "i",
            }
        return query

    async def list_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        query = self._build_admin_filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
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

    async def count_all(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        category: str | None = None,
        assigned_employee_id: str | None = None,
        customer_id: str | None = None,
        ticket_code: str | None = None,
    ) -> int:
        query = self._build_admin_filter(
            status=status,
            priority=priority,
            category=category,
            assigned_employee_id=assigned_employee_id,
            customer_id=customer_id,
            ticket_code=ticket_code,
        )
        return int(await self._collection.count_documents(query))

    async def unassign(self, ticket_id: str) -> TicketDocument | None:
        try:
            oid = to_object_id(ticket_id)
        except ValueError:
            return None
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": {"assigned_employee_id": None, "status": TicketStatus.OPEN.value, "updated_at": utc_now()}},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    async def get_trends_aggregation(
        self,
        granularity: Literal["daily", "weekly"],
        start_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> list[dict[str, Any]]:
        match_stage: dict[str, Any] = {}
        if start_date is not None or end_date is not None:
            created_range: dict[str, datetime] = {}
            if start_date is not None:
                created_range["$gte"] = start_date
            if end_date is not None:
                created_range["$lte"] = end_date
            match_stage["created_at"] = created_range

        date_format = "%Y-%m-%d" if granularity == "daily" else "%Y-W%V"
        pipeline: list[dict[str, Any]] = []
        if match_stage:
            pipeline.append({"$match": match_stage})
        pipeline.extend(
            [
                {
                    "$group": {
                        "_id": {
                            "$dateToString": {
                                "format": date_format,
                                "date": "$created_at",
                            }
                        },
                        "count": {"$sum": 1},
                    }
                },
                {"$sort": {"_id": 1}},
            ]
        )
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=365)
        return [{"period": r["_id"], "count": int(r["count"])} for r in rows]

    async def get_category_aggregation(self) -> list[dict[str, Any]]:
        pipeline: list[dict[str, Any]] = [
            {
                "$group": {
                    "_id": {"$ifNull": ["$category", "uncategorized"]},
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"count": -1}},
        ]
        cursor = await self._collection.aggregate(pipeline)
        rows = await cursor.to_list(length=100)
        return [
            {
                "category": (r["_id"] or "uncategorized"),
                "count": int(r["count"]),
            }
            for r in rows
        ]
