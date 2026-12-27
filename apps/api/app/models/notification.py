from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.db.serialization import PyObjectId, utc_now


class NotificationCreate(BaseModel):
    """Payload for creating a new notification document."""

    user_id: PyObjectId
    message: str = Field(..., min_length=1, max_length=500)
    notification_type: str = Field(default="info", min_length=2, max_length=50)
    is_read: bool = False


class NotificationDocument(BaseModel):
    """Serialized representation of a MongoDB `notifications` document."""

    model_config = ConfigDict(populate_by_name=True)

    id: PyObjectId
    user_id: PyObjectId
    message: str
    notification_type: str
    is_read: bool
    created_at: datetime = Field(default_factory=utc_now)
