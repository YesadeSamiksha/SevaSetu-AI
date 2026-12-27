import asyncio
import json
import logging
import uuid
from typing import Any

import httpx2

from app.core.config import get_settings
from app.services.ai.exceptions import (
    SarvamAuthError,
    SarvamBadRequestError,
    SarvamConfigurationError,
    SarvamInsufficientCreditsError,
    SarvamProviderError,
    SarvamRateLimitError,
    SarvamTimeoutError,
)

logger = logging.getLogger(__name__)

_TRANSIENT_STATUS_CODES = {429, 500, 502, 503, 504}


def _extract_safe_provider_error(response: httpx2.Response) -> tuple[str, str]:
    """Extract provider error code and sanitized message without secrets."""
    try:
        data = response.json()
    except (json.JSONDecodeError, ValueError):
        return "non_json_error", f"HTTP {response.status_code}"

    if not isinstance(data, dict):
        return "unexpected_error", f"HTTP {response.status_code}"

    err = data.get("error")
    if isinstance(err, dict):
        code = str(err.get("code") or err.get("type") or "provider_error")
        msg = str(err.get("message") or f"HTTP {response.status_code}")
        return code[:64], msg[:200]

    code = str(data.get("code") or "provider_error")
    msg = str(data.get("message") or data.get("detail") or f"HTTP {response.status_code}")
    return code[:64], msg[:200]


class SarvamClient:
    """Async HTTP client for Sarvam AI REST APIs with safe retries and error mapping."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        timeout_seconds: float | None = None,
        max_retries: int | None = None,
        transport: httpx2.AsyncBaseTransport | None = None,
    ) -> None:
        settings = get_settings()
        self._api_key = (
            api_key if api_key is not None else settings.sarvam_api_key
        ).strip()
        self._base_url = (base_url or settings.sarvam_base_url).rstrip("/")
        self._timeout = (
            timeout_seconds
            if timeout_seconds is not None
            else settings.sarvam_timeout_seconds
        )
        self._max_retries = (
            max_retries if max_retries is not None else settings.sarvam_max_retries
        )
        self._transport = transport
        self.last_retry_count = 0

    def ensure_configured(self) -> str:
        """Verify that SARVAM_API_KEY is present without exposing it."""
        if not self._api_key:
            raise SarvamConfigurationError(
                "SARVAM_API_KEY is not configured."
            )
        return self._api_key

    def _headers(self) -> dict[str, str]:
        return {"api-subscription-key": self.ensure_configured()}

    def _raise_for_status(
        self, response: httpx2.Response, request_id: str, path: str
    ) -> None:
        code = response.status_code
        if 200 <= code < 300:
            return

        err_code, safe_msg = _extract_safe_provider_error(response)
        if code in (401, 403):
            stage = "auth"
            logger.error(
                "sarvam_error request_id=%s stage=%s path=%s status=%s code=%s msg=%s",
                request_id,
                stage,
                path,
                code,
                err_code,
                safe_msg,
            )
            raise SarvamAuthError()
        if code == 402:
            stage = "credits"
            logger.error(
                "sarvam_error request_id=%s stage=%s path=%s status=%s code=%s msg=%s",
                request_id,
                stage,
                path,
                code,
                err_code,
                safe_msg,
            )
            raise SarvamInsufficientCreditsError()
        if code in (400, 422):
            stage = "request_validation"
            logger.warning(
                "sarvam_error request_id=%s stage=%s path=%s status=%s code=%s msg=%s",
                request_id,
                stage,
                path,
                code,
                err_code,
                safe_msg,
            )
            raise SarvamBadRequestError(
                f"Sarvam AI rejected the request (HTTP {code})."
            )
        if code == 429:
            stage = "rate_limit"
            logger.warning(
                "sarvam_error request_id=%s stage=%s path=%s status=%s code=%s msg=%s",
                request_id,
                stage,
                path,
                code,
                err_code,
                safe_msg,
            )
            raise SarvamRateLimitError()

        stage = "provider_outage"
        logger.error(
            "sarvam_error request_id=%s stage=%s path=%s status=%s code=%s msg=%s",
            request_id,
            stage,
            path,
            code,
            err_code,
            safe_msg,
        )
        raise SarvamProviderError(
            f"Sarvam AI provider error (HTTP {code})."
        )

    async def post_json(
        self,
        path: str,
        payload: dict[str, Any],
        *,
        allow_status_retries: bool = True,
    ) -> dict[str, Any]:
        """Send an async JSON POST request with bounded retries on transient errors."""
        return await self._request_with_retry(
            method="POST",
            path=path,
            allow_status_retries=allow_status_retries,
            json=payload,
        )

    async def post_multipart(
        self,
        path: str,
        data: dict[str, Any],
        files: dict[str, Any],
        *,
        allow_status_retries: bool = True,
    ) -> dict[str, Any]:
        """Send an async multipart/form-data POST request."""
        return await self._request_with_retry(
            method="POST",
            path=path,
            allow_status_retries=allow_status_retries,
            data=data,
            files=files,
        )

    async def _request_with_retry(
        self,
        method: str,
        path: str,
        *,
        allow_status_retries: bool = True,
        **kwargs: Any,
    ) -> dict[str, Any]:
        headers = self._headers()
        url = f"{self._base_url}{path}"
        request_id = uuid.uuid4().hex[:12]
        self.last_retry_count = 0

        async with httpx2.AsyncClient(
            timeout=self._timeout,
            transport=self._transport,
        ) as client:
            for attempt in range(self._max_retries + 1):
                self.last_retry_count = attempt
                try:
                    response = await client.request(
                        method=method,
                        url=url,
                        headers=headers,
                        **kwargs,
                    )
                    if (
                        allow_status_retries
                        and response.status_code in _TRANSIENT_STATUS_CODES
                        and attempt < self._max_retries
                    ):
                        await asyncio.sleep(0.5 * (2**attempt))
                        continue

                    self._raise_for_status(response, request_id, path)
                    try:
                        return response.json()
                    except (json.JSONDecodeError, ValueError) as exc:
                        logger.error(
                            "sarvam_error request_id=%s stage=malformed_json path=%s status=%s",
                            request_id,
                            path,
                            response.status_code,
                        )
                        raise SarvamProviderError(
                            "AI provider returned malformed JSON."
                        ) from exc
                except httpx2.TimeoutException as exc:
                    if attempt < self._max_retries:
                        await asyncio.sleep(0.25 * (attempt + 1))
                        continue
                    logger.warning(
                        "sarvam_error request_id=%s stage=timeout path=%s",
                        request_id,
                        path,
                    )
                    raise SarvamTimeoutError() from exc
                except httpx2.HTTPError as exc:
                    if attempt < self._max_retries:
                        await asyncio.sleep(0.25 * (attempt + 1))
                        continue
                    logger.error(
                        "sarvam_error request_id=%s stage=network path=%s error=%s",
                        request_id,
                        path,
                        type(exc).__name__,
                    )
                    raise SarvamProviderError() from exc

        raise SarvamProviderError()
