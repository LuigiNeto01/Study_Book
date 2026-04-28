from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    log_level: str = "INFO"

    database_url: str

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60

    openai_api_key: str
    openai_embedding_model: str = "text-embedding-3-small"
    openai_embedding_dim: int = 1536

    codex_bridge_url: str = "http://codex-bridge:47831"
    codex_bridge_model: str = "gpt-5.4"
    codex_bridge_reasoning_effort: str = "medium"
    codex_bridge_timeout_seconds: float = 120.0

    upload_dir: str = "./uploads"
    max_upload_size_mb: int = 20
    allowed_file_extensions: str = "pdf,txt,docx,md"

    chunk_size_tokens: int = 500
    chunk_overlap_tokens: int = 50
    top_k_chunks: int = 5
    compact_after_messages: int = 20
    compact_keep_recent: int = 8

    @property
    def allowed_extensions_set(self) -> set[str]:
        return {ext.strip().lower() for ext in self.allowed_file_extensions.split(",") if ext.strip()}

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]


settings = get_settings()
