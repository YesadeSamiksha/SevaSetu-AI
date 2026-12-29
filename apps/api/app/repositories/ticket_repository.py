import re
from datetime import datetime
from enum import Enum
from typing import Any, Literal

from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection

from app.db.serialization import serialize_document, to_object_id, utc_now
from app.models.ticket import (
    TicketCreate,
    TicketDocument,
    TicketPriority,
    TicketStatus,
    TicketUpdate,
)

_ACTIVE_CLOSED_STATUSES = [TicketStatus.RESOLVED.value, TicketStatus.CLOSED.value]
_PRIORITY_ORDER: dict[TicketPriority, int] = {
    TicketPriority.URGENT: 0,
    TicketPriority.HIGH: 1,
    TicketPriority.MEDIUM: 2,
    TicketPriority.LOW: 3,
}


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
            "tags": payload.tags,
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
            {
                "$set": {
                    "assigned_employee_id": None,
                    "assignment_status": "unassigned",
                    "status": TicketStatus.OPEN.value,
                    "updated_at": utc_now(),
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    async def claim_ticket(
        self, ticket_id: str, employee_id: str
    ) -> TicketDocument | None:
        """Atomically claim an unassigned ticket (or confirm ownership by the same employee)."""
        try:
            oid = to_object_id(ticket_id)
        except ValueError:
            return None
        doc = await self._collection.find_one_and_update(
            {
                "_id": oid,
                "$or": [
                    {"assigned_employee_id": None},
                    {"assigned_employee_id": employee_id},
                ],
            },
            {
                "$set": {
                    "assigned_employee_id": employee_id,
                    "assignment_status": "assigned",
                    "updated_at": utc_now(),
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None

    @staticmethod
    def _build_inbox_filter(
        employee_id: str,
        queue: str,
        search: str | None = None,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
    ) -> dict[str, Any]:
        clauses: list[dict[str, Any]] = []

        if queue == "all_open":
            clauses.append({"status": {"$nin": _ACTIVE_CLOSED_STATUSES}})
        elif queue == "my":
            clauses.append(
                {
                    "assigned_employee_id": employee_id,
                    "status": {"$nin": _ACTIVE_CLOSED_STATUSES},
                }
            )
        elif queue == "unassigned":
            clauses.append(
                {
                    "assigned_employee_id": None,
                    "status": {"$nin": _ACTIVE_CLOSED_STATUSES},
                }
            )
        elif queue == "priority":
            clauses.append(
                {
                    "priority": {
                        "$in": [
                            TicketPriority.URGENT.value,
                            TicketPriority.HIGH.value,
                        ]
                    },
                    "status": {"$nin": _ACTIVE_CLOSED_STATUSES},
                }
            )
        elif queue == "ai":
            clauses.append(
                {
                    "assigned_employee_id": None,
                    "status": TicketStatus.OPEN.value,
                }
            )
        elif queue == "pending":
            clauses.append({"status": TicketStatus.PENDING.value})
        elif queue == "resolved":
            clauses.append({"status": {"$in": _ACTIVE_CLOSED_STATUSES}})
        elif queue == "all":
            pass
        else:
            clauses.append({"status": {"$nin": _ACTIVE_CLOSED_STATUSES}})

        if status is not None:
            clauses.append({"status": status.value})
        if priority is not None:
            clauses.append({"priority": priority.value})
        if search and search.strip():
            escaped = re.escape(search.strip())
            regex = {"$regex": escaped, "$options": "i"}
            clauses.append(
                {
                    "$or": [
                        {"ticket_code": regex},
                        {"title": regex},
                        {"description": regex},
                        {"order_ref": regex},
                        {"tags": regex},
                    ]
                }
            )

        if not clauses:
            return {}
        if len(clauses) == 1:
            return clauses[0]
        return {"$and": clauses}

    async def list_inbox_tickets(
        self,
        employee_id: str,
        queue: str = "all_open",
        sort_by: str = "oldest",
        search: str | None = None,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[TicketDocument]:
        query = self._build_inbox_filter(
            employee_id=employee_id,
            queue=queue,
            search=search,
            status=status,
            priority=priority,
        )
        if sort_by == "priority":
            fetch_limit = max(skip + limit, 500)
            cursor = (
                self._collection.find(query)
                .sort("sla_deadline", ASCENDING)
                .limit(fetch_limit)
            )
            docs = await cursor.to_list(length=fetch_limit)
            parsed = [
                TicketDocument.model_validate(serialize_document(doc))
                for doc in docs
            ]
            parsed.sort(
                key=lambda t: (
                    _PRIORITY_ORDER.get(t.priority, 4),
                    t.sla_deadline,
                )
            )
            return parsed[skip : skip + limit]

        if sort_by == "newest":
            sort_field, sort_dir = "created_at", DESCENDING
        elif sort_by == "sla":
            sort_field, sort_dir = "sla_deadline", ASCENDING
        else:
            sort_field, sort_dir = "created_at", ASCENDING

        cursor = (
            self._collection.find(query)
            .sort(sort_field, sort_dir)
            .skip(skip)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [
            TicketDocument.model_validate(serialize_document(doc))
            for doc in docs
        ]

    async def count_inbox_tickets(
        self,
        employee_id: str,
        queue: str = "all_open",
        search: str | None = None,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
    ) -> int:
        query = self._build_inbox_filter(
            employee_id=employee_id,
            queue=queue,
            search=search,
            status=status,
            priority=priority,
        )
        return int(await self._collection.count_documents(query))

    async def get_employee_queue_counts(
        self, employee_id: str
    ) -> dict[str, int]:
        queues = (
            "all_open",
            "my",
            "unassigned",
            "priority",
            "ai",
            "pending",
            "resolved",
        )
        counts: dict[str, int] = {}
        for queue in queues:
            counts[queue] = await self.count_inbox_tickets(
                employee_id=employee_id,
                queue=queue,
            )
        return counts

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
        raw_updates = payload.model_dump(exclude_none=True)
        if not raw_updates:
            return await self.get_by_id(ticket_id)
        updates = {
            k: (v.value if isinstance(v, Enum) else v)
            for k, v in raw_updates.items()
        }
        updates["updated_at"] = utc_now()
        doc = await self._collection.find_one_and_update(
            {"_id": oid},
            {"$set": updates},
            return_document=ReturnDocument.AFTER,
        )
        serialized = serialize_document(doc)
        return TicketDocument.model_validate(serialized) if serialized else None
