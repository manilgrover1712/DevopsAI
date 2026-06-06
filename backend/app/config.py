from pydantic_settings import BaseSettings
from functools import lru_cache
from typing import List


class Settings(BaseSettings):
    # App
    app_name: str = "OpsPilot AI"
    debug: bool = True

    # Database
    database_url: str = "postgresql+asyncpg://opspilot:opspilot@localhost:5432/opspilot"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Ollama
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "phi3:mini"

    # ChromaDB
    chroma_host: str = "localhost"
    chroma_port: int = 8100

    # Actions
    enable_k8s_write_actions: bool = True

    # Kubernetes client (seconds) — prevents hung API calls from blocking the server
    k8s_request_timeout_seconds: float = 5.0
    k8s_chat_context_timeout_seconds: float = 15.0

    # CORS
    cors_allow_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Schema management
    # - create_all: create tables on startup (dev)
    # - none: do not manage schema (use Alembic / external migrations)
    db_schema_strategy: str = "create_all"

    # JWT
    jwt_secret_key: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expiration_minutes: int = 1440

    # Secrets at rest
    # Use: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
    credential_encryption_key: str = ""

    # RBAC: no public signup. First user is created when DB is empty if password is set.
    # If this email already exists, it is promoted to admin on each startup when not admin.
    bootstrap_admin_email: str = ""
    bootstrap_admin_password: str = ""
    bootstrap_admin_full_name: str = ""

    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.cors_allow_origins.split(",") if o.strip()]

    class Config:
        env_file = ".env"


@lru_cache
def get_settings() -> Settings:
    return Settings()
