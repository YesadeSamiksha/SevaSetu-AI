from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized application settings loaded from environment variables."""

    app_env: str = "development"
    app_name: str = "Seva Setu AI"
    mongodb_uri: str = ""
    mongodb_db_name: str = "seva_setu_ai"
    cors_origins: str = "http://localhost:3000"
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"
    sarvam_chat_model: str = "sarvam-105b"
    sarvam_stt_model: str = "saaras:v4"
    sarvam_tts_model: str = "bulbul:v4-flash"
    sarvam_translation_model: str = "mayura:v1"
    sarvam_timeout_seconds: float = 20.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        """Return True when running in a production environment."""
        return self.app_env.strip().lower() in {"production", "prod"}

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip().rstrip("/")
        ]


def validate_runtime_settings() -> None:
    """Validate CORS and required production settings at startup."""
    settings = get_settings()
    origins = settings.cors_origin_list
    if "*" in origins:
        raise RuntimeError(
            "Wildcard '*' is not allowed in CORS_ORIGINS when credentials are enabled."
        )

    if not settings.is_production:
        return

    missing: list[str] = []
    if not settings.mongodb_uri.strip():
        missing.append("MONGODB_URI")
    if not settings.mongodb_db_name.strip():
        missing.append("MONGODB_DB_NAME")
    if not settings.sarvam_api_key.strip():
        missing.append("SARVAM_API_KEY")
    if not origins:
        missing.append("CORS_ORIGINS")

    if missing:
        raise RuntimeError(
            f"Missing required production environment settings: {', '.join(missing)}"
        )


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
