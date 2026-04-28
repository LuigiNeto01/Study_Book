from __future__ import annotations

from openai import OpenAI

from app.config import settings
from app.utils.logger import get_logger


logger = get_logger(__name__)


class AIClient:
    """Cliente apenas para embeddings (chat e feito pelo codex-bridge)."""

    def __init__(self) -> None:
        self._client = OpenAI(api_key=settings.openai_api_key)
        self.embedding_model = settings.openai_embedding_model
        self.embedding_dim = settings.openai_embedding_dim

    def embed(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        resp = self._client.embeddings.create(model=self.embedding_model, input=texts)
        return [item.embedding for item in resp.data]

    def embed_one(self, text: str) -> list[float]:
        return self.embed([text])[0]


_client: AIClient | None = None


def get_ai_client() -> AIClient:
    global _client
    if _client is None:
        _client = AIClient()
    return _client
