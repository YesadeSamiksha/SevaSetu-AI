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
    sarvam_enabled: bool = True
    sarvam_chat_enabled: bool = True
    sarvam_triage_enabled: bool = True
    sarvam_translate_enabled: bool = True
    sarvam_stt_enabled: bool = True
    sarvam_tts_enabled: bool = True
    sarvam_chat_max_tokens: int = 1800
    sarvam_chat_max_history: int = 8
    sarvam_chat_max_input_chars: int = 2000
    sarvam_max_retries: int = 1
    sarvam_rate_limit_window_seconds: int = 60
    sarvam_chat_rate_limit: int = 15
    sarvam_triage_rate_limit: int = 10
    sarvam_translate_rate_limit: int = 120
    sarvam_stt_rate_limit: int = 15
    sarvam_tts_rate_limit: int = 20
    sarvam_widget_ip_rate_limit: int = 10
    sarvam_daily_global_budget: int = 2000
    sarvam_daily_user_budget: int = 100
    sarvam_daily_chat_limit: int = 800
    sarvam_daily_triage_limit: int = 400
    sarvam_daily_translate_limit: int = 500
    sarvam_daily_stt_limit: int = 200
    sarvam_daily_tts_limit: int = 300
    sarvam_budget_warning_ratio: float = 0.8
    sarvam_ops_token: str = ""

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
