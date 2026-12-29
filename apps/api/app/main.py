from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.admin import router as admin_router
from app.api.routes.auth import router as auth_router
from app.api.routes.customer import router as customer_router
from app.api.routes.employee import router as employee_router
from app.api.routes.health import router as health_router
from app.api.routes.ops import router as ops_router
from app.api.routes.widget import router as widget_router
from app.core.config import get_settings, validate_runtime_settings
from app.core.security import validate_jwt_settings
from app.db.mongodb import db_manager

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Manage startup and shutdown resources for the FastAPI app."""
    validate_jwt_settings()
    validate_runtime_settings()
    runtime_settings = get_settings()
    await db_manager.connect(
        uri=runtime_settings.mongodb_uri,
        db_name=runtime_settings.mongodb_db_name,
    )
    try:
        yield
    finally:
        await db_manager.close()


app = FastAPI(
    title=f"{settings.app_name} API",
    description="Backend API for Seva Setu AI — Multilingual Customer Support & Workforce Intelligence.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(customer_router)
app.include_router(employee_router)
app.include_router(admin_router)
app.include_router(widget_router)
app.include_router(ops_router)


@app.get("/", tags=["Root"])
async def read_root() -> dict[str, str]:
    """Root endpoint returning basic API metadata."""
    return {
        "service": settings.app_name,
        "status": "running",
        "docs": "/docs",
    }
