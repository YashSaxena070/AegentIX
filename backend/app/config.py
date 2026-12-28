"""All settings come from environment variables (or backend/.env)."""

from email.utils import parseaddr

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-only-secret-change-me-before-deploying"
PRODUCTION_API = 'https://aegentix-ygbu.onrender.com'
PRODUCTION_REPO = 'YashSaxena070/AegentIX'
PRODUCTION_MAIL_FROM = 'Aegentix <notifications@admin.aegentix.com>'


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_ENV: str = "development"  # "development" or "production"
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgrespassword@localhost:5432/aegentix"

    # Protects stored credentials, MFA setup and shared rate-limit identifiers.
    SECRET_KEY: str = DEV_SECRET
    TOKEN_EXPIRE_HOURS: int = Field(default=24 * 7, ge=1)
    RECOVERY_FROM: str = ""
    RESEND_API_KEY: str = ""
    OIDC_ISSUER: str = "https://accounts.google.com"
    # Accept the existing Render spelling during migration. The canonical name takes precedence.
    OIDC_CLIENT_ID: str = Field(default="", validation_alias=AliasChoices("OIDC_CLIENT_ID", "OIDC_CLIEND_ID"))
    OIDC_CLIENT_SECRET: str = ""
    OPS_WEBHOOK_URL: str = ""
    OPS_ALERT_EMAIL: str = ""
    RENDER: bool = False
    RENDER_GIT_COMMIT: str = ""
    RENDER_GIT_REPO_SLUG: str = ""
    RENDER_GIT_BRANCH: str = ""
    RENDER_EXTERNAL_URL: str = ""
    ACTIONS_BACKUP_ENABLED: bool = True
    TRUSTED_PROXY_CIDRS: str = "127.0.0.1/32,::1/128"

    # Comma-separated list of frontend origins allowed to call the API.
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Any OpenAI-compatible API works: OpenAI, Groq, OpenRouter, Ollama, ...
    LLM_API_KEY: str = ""
    LLM_BASE_URL: str = ""  # empty = OpenAI. Groq: https://api.groq.com/openai/v1
    LLM_MODEL: str = "gpt-4o-mini"

    # Public URL of this API. Agents use it to reach the sandbox tool proxy.
    PUBLIC_API_URL: str = "http://localhost:8000"
    # Where people open the app. Used for links in alerts.
    APP_URL: str = "http://localhost:5173"

    # Evaluation limits
    AGENT_TIMEOUT_SECONDS: int = 60
    MAX_TURNS: int = 4  # user/agent exchanges per test
    PARALLEL_TESTS: int = 4  # tests run at the same time within one run
    MAX_TESTS_PER_RUN: int = 50
    RUN_WORKER: bool = True  # set false when running python -m app.worker separately
    OBSERVATION_RETENTION_DAYS: int = 30
    OBSERVATIONS_PER_HOUR: int = 10_000

    # Cost controls for Aegentix's own LLM calls (simulated user, judge, test writing).
    DAILY_TOKEN_BUDGET: int = 300_000  # per user, resets at midnight UTC. 0 = no limit
    SERVER_DAILY_TOKEN_BUDGET: int = 3_000_000  # all users together, so many accounts can't add up. 0 = no limit
    RUNS_PER_HOUR: int = 20  # per user
    TEST_WRITES_PER_HOUR: int = 10  # "Generate tests" and "Import conversation", per user
    LLM_REQUESTS_PER_MINUTE: int = 30  # for the whole server, to stay under the provider's limit
    LLM_CACHE_HOURS: int = 24  # identical LLM calls within this window are answered for free. 0 = off
    # Optional, to show costs in dollars: your model's price per million tokens.
    LLM_PRICE_INPUT_PER_M: float = 0
    LLM_PRICE_OUTPUT_PER_M: float = 0
    LLM_ALERT_PERCENT: int = Field(default=80, ge=1, le=100)
    LLM_DAILY_SPEND_ALERT_USD: float = Field(default=0.0, ge=0, allow_inf_nan=False)

    # Allow agent URLs on private networks (localhost, 10.x, ...)? Blocking them stops
    # users from making the server call internal systems. Default: allowed in
    # development (to test agents on your machine), blocked in production.
    ALLOW_PRIVATE_URLS: bool | None = None

    @property
    def is_production(self) -> bool:
        return self.APP_ENV == "production"

    @property
    def is_hosted_production(self) -> bool:
        return (self.RENDER and self.is_production and self.RENDER_GIT_BRANCH == 'main'
                and self.RENDER_GIT_REPO_SLUG.lower() == PRODUCTION_REPO.lower()
                and self.RENDER_EXTERNAL_URL.rstrip('/') == PRODUCTION_API
                and self.PUBLIC_API_URL.rstrip('/') == PRODUCTION_API)

    @property
    def mail_sender(self) -> str:
        # Only this deployment should use the owner's verified domain in place of Resend's sample.
        if self.is_hosted_production and parseaddr(self.RECOVERY_FROM)[1].lower() == 'onboarding@resend.dev':
            return PRODUCTION_MAIL_FROM
        return self.RECOVERY_FROM

    @property
    def recovery_mail_enabled(self) -> bool:
        return bool(self.RESEND_API_KEY and self.RECOVERY_FROM and
                    (not self.is_production or self.APP_URL.startswith("https://")))

    @property
    def alert_mail_enabled(self) -> bool:
        return bool(self.RESEND_API_KEY and self.RECOVERY_FROM and self.OPS_ALERT_EMAIL)

    @property
    def test_mail_sender(self) -> bool:
        return parseaddr(self.mail_sender)[1].lower().endswith('@resend.dev')

    @property
    def sso_enabled(self) -> bool:
        return bool(self.OIDC_ISSUER.startswith("https://") and self.OIDC_CLIENT_ID and self.OIDC_CLIENT_SECRET
                    and (not self.is_production or self.APP_URL.startswith("https://")))

    @field_validator('OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'OIDC_ISSUER', 'APP_URL',
                     'RESEND_API_KEY', 'RECOVERY_FROM', 'OPS_ALERT_EMAIL')
    @classmethod
    def trim_provider_settings(cls, value: str) -> str:
        return value.strip()

    @property
    def missing_integration_settings(self) -> list[str]:
        """For private deployment diagnostics only. Never expose values or user data."""
        missing = [name for name in ('OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET', 'RESEND_API_KEY',
                                     'RECOVERY_FROM', 'OPS_ALERT_EMAIL') if not getattr(self, name)]
        if self.is_production and not self.APP_URL.startswith('https://'):
            missing.append('APP_URL')
        if not self.OIDC_ISSUER.startswith('https://'):
            missing.append('OIDC_ISSUER')
        return missing

    @field_validator("DATABASE_URL")
    @classmethod
    def use_installed_postgres_driver(cls, url: str) -> str:
        """Hosts like Neon and Render hand out postgres:// or postgresql:// URLs. SQLAlchemy
        reads those as the psycopg2 driver; this app installs psycopg (version 3)."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    @field_validator("ALLOW_PRIVATE_URLS", mode="before")
    @classmethod
    def empty_means_default(cls, value):
        return None if value == "" else value

    @property
    def allow_private_urls(self) -> bool:
        if self.ALLOW_PRIVATE_URLS is None:
            return not self.is_production
        return self.ALLOW_PRIVATE_URLS

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()

if settings.is_production and (settings.SECRET_KEY == DEV_SECRET or len(settings.SECRET_KEY) < 32):
    raise RuntimeError("Set SECRET_KEY to a random value of 32+ characters before running in production.")
