from __future__ import annotations

import tiktoken

from app.config import settings
from app.lib.ai_client import get_ai_client


_ENCODING_NAME = "cl100k_base"


class EmbeddingService:
    def __init__(self) -> None:
        self._encoding = tiktoken.get_encoding(_ENCODING_NAME)
        self._ai = get_ai_client()

    def count_tokens(self, text: str) -> int:
        return len(self._encoding.encode(text or ""))

    def chunk_text(
        self,
        text: str,
        *,
        chunk_size: int | None = None,
        overlap: int | None = None,
    ) -> list[str]:
        chunk_size = chunk_size or settings.chunk_size_tokens
        overlap = overlap or settings.chunk_overlap_tokens
        if chunk_size <= 0:
            raise ValueError("chunk_size must be positive")
        if overlap >= chunk_size:
            overlap = max(0, chunk_size // 10)

        tokens = self._encoding.encode(text)
        if not tokens:
            return []

        step = chunk_size - overlap
        chunks: list[str] = []
        start = 0
        while start < len(tokens):
            window = tokens[start : start + chunk_size]
            chunks.append(self._encoding.decode(window).strip())
            if start + chunk_size >= len(tokens):
                break
            start += step
        return [c for c in chunks if c]

    def embed_chunks(self, texts: list[str], *, batch_size: int = 64) -> list[list[float]]:
        result: list[list[float]] = []
        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            result.extend(self._ai.embed(batch))
        return result

    def embed_query(self, query: str) -> list[float]:
        return self._ai.embed_one(query)
