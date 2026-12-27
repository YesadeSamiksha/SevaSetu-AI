from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.db.mongodb import db_manager
from app.schemas.health import DatabaseHealthResponse, HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
async def get_health() -> HealthResponse:
    """Return application liveness status."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        environment=settings.app_env,
    )


@router.get(
    "/health/db",
    response_model=DatabaseHealthResponse,
    responses={503: {"model": DatabaseHealthResponse}},
)
async def get_database_health() -> DatabaseHealthResponse | JSONResponse:
    """Verify MongoDB Atlas connectivity using an async ping."""
    settings = get_settings()
    connected, detail = await db_manager.ping()
    payload = DatabaseHealthResponse(
        status="ok" if connected else "unavailable",
        database=settings.mongodb_db_name,
        connected=connected,
        detail=detail,
    )
    if not connected:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload.model_dump(),
        )
    return payload
