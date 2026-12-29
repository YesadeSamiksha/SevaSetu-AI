class SarvamServiceError(Exception):
    """Base exception for Sarvam AI provider failures (never contains secrets)."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class SarvamConfigurationError(SarvamServiceError):
    """Raised when Sarvam AI credentials or configuration are missing."""

    def __init__(self, message: str = "Sarvam AI service is not configured.") -> None:
        super().__init__(message, status_code=503)


class SarvamAuthError(SarvamServiceError):
    """Raised on 401/403 authentication failure from Sarvam AI."""

    def __init__(self, message: str = "AI provider authentication failed.") -> None:
        super().__init__(message, status_code=502)


class SarvamBadRequestError(SarvamServiceError):
    """Raised on 400/422 validation errors from Sarvam AI or unsupported inputs."""

    def __init__(self, message: str = "Invalid request to AI provider.") -> None:
        super().__init__(message, status_code=400)


class SarvamInsufficientCreditsError(SarvamServiceError):
    """Raised on 402 insufficient credits from Sarvam AI."""

    def __init__(self, message: str = "AI provider credits exhausted.") -> None:
        super().__init__(message, status_code=503)


class SarvamRateLimitError(SarvamServiceError):
    """Raised on 429 rate limit after transient retries are exhausted."""

    def __init__(self, message: str = "AI provider rate limit exceeded. Please try again shortly.") -> None:
        super().__init__(message, status_code=429)


class SarvamTimeoutError(SarvamServiceError):
    """Raised when Sarvam AI request times out."""

    def __init__(self, message: str = "AI provider request timed out.") -> None:
        super().__init__(message, status_code=504)


class SarvamProviderError(SarvamServiceError):
    """Raised when Sarvam AI returns 5xx or unexpected response."""

    def __init__(self, message: str = "AI provider is temporarily unavailable.") -> None:
        super().__init__(message, status_code=502)


class SarvamDisabledError(SarvamServiceError):
    """Raised when Sarvam AI or a specific operation is disabled by configuration."""

    def __init__(
        self,
        message: str = "This AI feature is currently disabled by system configuration.",
    ) -> None:
        super().__init__(message, status_code=503)
