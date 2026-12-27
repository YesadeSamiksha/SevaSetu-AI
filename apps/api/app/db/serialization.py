from collections.abc import Mapping
from datetime import datetime, timezone
from typing import Annotated, Any

from bson import ObjectId
from bson.errors import InvalidId
from pydantic import BeforeValidator


def utc_now() -> datetime:
    """Return the current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def validate_object_id(value: Any) -> str:
    """Validate an ObjectId or 24-char hex string and return its string form."""
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, str) and ObjectId.is_valid(value):
        return value
    raise ValueError("Invalid MongoDB ObjectId")


PyObjectId = Annotated[str, BeforeValidator(validate_object_id)]


def to_object_id(value: str | ObjectId) -> ObjectId:
    """Convert a string or ObjectId to a BSON ObjectId."""
    if isinstance(value, ObjectId):
        return value
    try:
        return ObjectId(value)
    except (InvalidId, TypeError) as exc:
        raise ValueError("Invalid MongoDB ObjectId") from exc


def serialize_value(value: Any) -> Any:
    """Recursively convert BSON ObjectIds into strings and normalize datetimes to UTC."""
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
    if isinstance(value, list):
        return [serialize_value(item) for item in value]
    if isinstance(value, Mapping):
        return {key: serialize_value(val) for key, val in value.items()}
    return value


def serialize_document(doc: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """Convert a MongoDB document into a JSON-safe dict with string `id`."""
    if doc is None:
        return None
    serialized: dict[str, Any] = {}
    for key, value in doc.items():
        if key == "_id":
            serialized["id"] = str(value)
        else:
            serialized[key] = serialize_value(value)
    return serialized
