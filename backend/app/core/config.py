from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
from typing import Optional


class Settings(BaseSettings):
    APP_NAME: str = "AgentGuard"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api"

    # Database: Supports PostgreSQL or SQLite
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgrespassword@localhost:5432/agentguard"

    # LLM Settings
    LLM_MODE: str = "real"  # "real" or "mock"
    LLM_PROVIDER: str = "groq"  # "openai", "groq", etc.
    LLM_API_KEY: Optional[str] = None
    LLM_MODEL: str = "openai/gpt-oss-120b"
    LLM_BASE_URL: Optional[str] = None

    # CORS
    CORS_ORIGINS: list[str] = ["*"]

    @field_validator("LLM_API_KEY", mode="before")
    @classmethod
    def clean_api_key(cls, v: Optional[str]) -> Optional[str]:
        if isinstance(v, str):
            v = v.strip()
            return v if v else None
        return v

    @field_validator("LLM_MODEL", mode="before")
    @classmethod
    def clean_model(cls, v: Optional[str]) -> str:
        if isinstance(v, str) and v.strip():
            return v.strip()
        return "openai/gpt-oss-120b"

    @field_validator("LLM_BASE_URL", mode="before")
    @classmethod
    def set_default_base_url(cls, v: Optional[str], info) -> Optional[str]:
        if v and isinstance(v, str) and v.strip():
            return v.strip()
        # Auto-configure based on LLM_PROVIDER
        provider = str(info.data.get("LLM_PROVIDER", "")).lower().strip()
        if provider == "groq":
            return "https://api.groq.com/openai/v1"
        return None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
