import asyncio
import logging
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


class SarvamClient:
    """Async HTTP client for Sarvam AI REST APIs with safe retries and error mapping."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        timeout_seconds: float | None = None,
        max_retries: int = 2,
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
        self._max_retries = max_retries
        self._transport = transport

    def ensure_configured(self) -> str:
        """Verify that SARVAM_API_KEY is present without exposing it."""
        if not self._api_key:
            raise SarvamConfigurationError(
                "SARVAM_API_KEY is not configured."
            )
        return self._api_key

    def _headers(self) -> dict[str, str]:
        return {"api-subscription-key": self.ensure_configured()}

    def _raise_for_status(self, response: httpx2.Response) -> None:
        code = response.status_code
        if 200 <= code < 300:
            return
        if code in (401, 403):
            raise SarvamAuthError()
        if code == 402:
            raise SarvamInsufficientCreditsError()
        if code in (400, 422):
            raise SarvamBadRequestError(
                f"Sarvam AI rejected the request (HTTP {code})."
            )
        if code == 429:
            raise SarvamRateLimitError()
        raise SarvamProviderError(
            f"Sarvam AI provider error (HTTP {code})."
        )

    async def post_json(
        self, path: str, payload: dict[str, Any]
    ) -> dict[str, Any]:
        """Send an async JSON POST request with bounded retries on transient errors."""
        return await self._request_with_retry(
            method="POST",
            path=path,
            json=payload,
        )

    async def post_multipart(
        self,
        path: str,
        data: dict[str, Any],
        files: dict[str, Any],
    ) -> dict[str, Any]:
        """Send an async multipart/form-data POST request."""
        return await self._request_with_retry(
            method="POST",
            path=path,
            data=data,
            files=files,
        )

    async def _request_with_retry(
        self,
        method: str,
        path: str,
        **kwargs: Any,
    ) -> dict[str, Any]:
        headers = self._headers()
        url = f"{self._base_url}{path}"

        async with httpx2.AsyncClient(
            timeout=self._timeout,
            transport=self._transport,
        ) as client:
            for attempt in range(self._max_retries + 1):
                try:
                    response = await client.request(
                        method=method,
                        url=url,
                        headers=headers,
                        **kwargs,
                    )
                    if (
                        response.status_code in _TRANSIENT_STATUS_CODES
                        and attempt < self._max_retries
                    ):
                        await asyncio.sleep(0.25 * (attempt + 1))
                        continue

                    self._raise_for_status(response)
                    return response.json()
                except httpx2.TimeoutException as exc:
                    if attempt < self._max_retries:
                        await asyncio.sleep(0.25 * (attempt + 1))
                        continue
                    logger.warning("Sarvam AI timeout on %s", path)
                    raise SarvamTimeoutError() from exc
                except httpx2.HTTPError as exc:
                    if attempt < self._max_retries:
                        await asyncio.sleep(0.25 * (attempt + 1))
                        continue
                    logger.error(
                        "Sarvam AI transport error on %s (%s)",
                        path,
                        type(exc).__name__,
                    )
                    raise SarvamProviderError() from exc

        raise SarvamProviderError()
