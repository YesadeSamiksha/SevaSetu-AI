from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Application health check response schema."""

    status: str
    service: str
    environment: str


class DatabaseHealthResponse(BaseModel):
    """Database connectivity health check response schema."""

    status: str
    database: str
    connected: bool
    detail: str
