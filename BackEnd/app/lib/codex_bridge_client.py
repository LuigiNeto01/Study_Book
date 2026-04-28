from __future__ import annotations

import httpx

from app.config import settings
from app.utils.logger import get_logger


logger = get_logger(__name__)


class CodexBridgeError(Exception):
    pass


class CodexBridgeClient:
    """HTTP client para o broker codex-bridge.

    Endpoint usado: POST {base_url}/v1/chat
    Payload:
        {"model": str, "reasoningEffort": str, "messages": [{"role","content"}, ...]}
    Resposta:
        {"requestId","provider","model","outputText"}
    """

    def __init__(self) -> None:
        self.base_url = settings.codex_bridge_url.rstrip("/")
        self.model = settings.codex_bridge_model
        self.reasoning_effort = settings.codex_bridge_reasoning_effort
        self.timeout = settings.codex_bridge_timeout_seconds

    def chat(self, messages: list[dict[str, str]]) -> str:
        if not messages:
            raise CodexBridgeError("messages must contain at least one entry")

        payload = {
            "model": self.model,
            "reasoningEffort": self.reasoning_effort,
            "messages": messages,
        }
        url = f"{self.base_url}/v1/chat"
        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.post(url, json=payload)
        except httpx.HTTPError as exc:
            raise CodexBridgeError(f"Falha ao contatar codex-bridge ({url}): {exc}") from exc

        if resp.status_code >= 400:
            try:
                detail = resp.json()
            except Exception:
                detail = resp.text
            raise CodexBridgeError(f"codex-bridge retornou {resp.status_code}: {detail}")

        try:
            data = resp.json()
        except ValueError as exc:
            raise CodexBridgeError(f"Resposta nao-JSON do codex-bridge: {exc}") from exc

        output = data.get("outputText")
        if not isinstance(output, str):
            raise CodexBridgeError(f"Resposta sem outputText: {data}")
        return output


_client: CodexBridgeClient | None = None


def get_codex_bridge_client() -> CodexBridgeClient:
    global _client
    if _client is None:
        _client = CodexBridgeClient()
    return _client
