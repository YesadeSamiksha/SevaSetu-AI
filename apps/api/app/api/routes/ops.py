import hmac
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status

from app.api.dependencies.ai import get_sarvam_control_service
from app.core.config import get_settings
from app.services.ai.control import SarvamControlService

router = APIRouter(prefix="/api/v1/ops", tags=["Operations"])


def require_ops_token(
    x_sarvam_ops_token: str | None = Header(default=None, alias="X-Sarvam-Ops-Token"),
) -> None:
    """Restrict operational usage endpoints to an explicit configured ops token."""
    expected = get_settings().sarvam_ops_token.strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Operational usage summary is not enabled.",
        )
    if not x_sarvam_ops_token or not hmac.compare_digest(
        x_sarvam_ops_token.strip(), expected
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid operational access token.",
        )


@router.get(
    "/sarvam-usage",
    dependencies=[Depends(require_ops_token)],
)
async def get_sarvam_usage_summary(
    hours: int = Query(default=24, ge=1, le=720),
    control: SarvamControlService = Depends(get_sarvam_control_service),
) -> dict[str, Any]:
    """Return aggregated, privacy-safe Sarvam AI usage metrics (no prompts or PII)."""
    return await control.get_usage_summary(hours=hours)
