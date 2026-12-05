import os
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    PROJECT_NAME: str = "ServiceTrack API"
    API_V1_STR: str = "/api"
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480  # 8 hours

    # CORS
    ALLOWED_ORIGINS: Union[List[str], str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @field_validator("ALLOWED_ORIGINS", mode="before")
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)

    # Rate Limiting & Proxy Configuration
    RATE_LIMIT_PUBLIC_TRACKING: str = "30/minute"
    REDIS_URL: Union[str, None] = None
    TRUSTED_PROXIES: Union[List[str], str] = ["127.0.0.1", "::1"]
    RATE_LIMIT_STRATEGY: str = "moving-window"
    RATE_LIMIT_IN_MEMORY_FALLBACK: bool = False
    RATE_LIMIT_FAIL_CLOSED_ON_REDIS_ERROR: bool = True

    @field_validator("TRUSTED_PROXIES", mode="before")
    def assemble_trusted_proxies(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, (list, str)):
            return v
        raise ValueError(v)

    # Database
    DATABASE_URL: str = "sqlite:///./servicetrack_dev.db"

    @property
    def sync_database_url(self) -> str:
        # Supabase / postgres URL fix: if URL starts with postgres://, SQLAlchemy expects postgresql://
        url = self.DATABASE_URL
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        return url

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def resolve_env_file() -> str:
    """Resolve the active dotenv file explicitly; default remains `.env`."""
    explicit_file = os.getenv("SERVICETRACK_ENV_FILE", "").strip()
    if explicit_file:
        if os.path.isfile(explicit_file):
            return explicit_file
        if not os.path.isabs(explicit_file):
            backend_relative = os.path.join(_BACKEND_DIR, explicit_file)
            if os.path.isfile(backend_relative):
                return backend_relative
        raise FileNotFoundError(
            f"Configured SERVICETRACK_ENV_FILE does not exist: {explicit_file}"
        )

    app_env = os.getenv("SERVICETRACK_ENV", "").strip().lower()
    if app_env == "uat":
        if os.path.isfile(".env.uat"):
            return ".env.uat"
        backend_uat = os.path.join(_BACKEND_DIR, ".env.uat")
        if os.path.isfile(backend_uat):
            return backend_uat
        raise FileNotFoundError(
            "UAT environment requested (SERVICETRACK_ENV=uat) but .env.uat was not found."
        )

    if app_env in ("", "dev", "development", "default"):
        return ".env"

    raise ValueError(
        f"Unsupported SERVICETRACK_ENV value: {app_env!r}. Expected 'development' or 'uat'."
    )


def _is_uat_mode(env_file: str) -> bool:
    return (
        os.getenv("SERVICETRACK_ENV", "").strip().lower() == "uat"
        or os.path.basename(env_file) == ".env.uat"
    )


_INSECURE_SECRET_KEYS = {
    "",
    "dev_secret_key_super_secure_for_servicetrack_sprint1_2026",
    "change_this_to_a_secure_random_secret_key_in_production",
    "changeme",
    "secret",
}


def _validate_secret_key(cfg: Settings, env_file: str) -> None:
    secret = (cfg.SECRET_KEY or "").strip()
    if not secret:
        raise ValueError(
            "Configuration error: SECRET_KEY must be explicitly configured."
        )
    env_name = (cfg.ENVIRONMENT or "").strip().lower()
    if env_name in ("uat", "production") or _is_uat_mode(env_file):
        if secret in _INSECURE_SECRET_KEYS or len(secret) < 32:
            raise ValueError(
                "Configuration error: A strong, non-default SECRET_KEY (>= 32 characters) is required for UAT and production environments."
            )


def create_settings() -> Settings:
    """Instantiate application settings from the resolved dotenv file."""
    env_file = resolve_env_file()
    cfg = Settings(_env_file=env_file)

    if _is_uat_mode(env_file):
        if not cfg.sync_database_url.startswith("postgresql://"):
            raise ValueError(
                "UAT mode requires a PostgreSQL DATABASE_URL in .env.uat."
            )
        if "ENVIRONMENT" not in cfg.model_fields_set and "ENVIRONMENT" not in os.environ:
            cfg = cfg.model_copy(update={"ENVIRONMENT": "uat"})

    _validate_secret_key(cfg, env_file)
    return cfg


settings = create_settings()
