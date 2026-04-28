from __future__ import annotations

from sqlalchemy.orm import Session

from app.config import settings
from app.lib.codex_bridge_client import get_codex_bridge_client
from app.models import Conversation, Message, MessageRole
from app.repositories.conversation_repository import ConversationRepository
from app.repositories.message_repository import MessageRepository
from app.utils.logger import get_logger


logger = get_logger(__name__)


SUMMARY_SYSTEM_PROMPT = (
    "Voce resume conversas para preservar contexto em chats longos. "
    "Produza um resumo objetivo, em pt-BR, em ate 12 linhas, capturando: "
    "(1) objetivo do usuario, (2) decisoes tomadas, (3) fatos importantes mencionados, "
    "(4) pendencias ou perguntas em aberto. Nao invente informacoes."
)


class CompactionService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.conversations = ConversationRepository(db)
        self.messages = MessageRepository(db)
        self._codex = get_codex_bridge_client()

    def maybe_compact(self, conversation: Conversation) -> bool:
        all_messages = self.messages.list_by_conversation(conversation.id)
        if len(all_messages) < settings.compact_after_messages:
            return False

        keep_recent = max(settings.compact_keep_recent, 2)
        old_messages = all_messages[:-keep_recent]
        if not old_messages:
            return False

        last_already_summarized = conversation.summary_until_message_id or 0
        new_to_summarize = [m for m in old_messages if m.id > last_already_summarized]
        if not new_to_summarize:
            return False

        summary = self._summarize(conversation.summary, new_to_summarize)
        conversation.summary = summary
        conversation.summary_until_message_id = old_messages[-1].id
        self.conversations.save(conversation)
        logger.info(
            "Conversation %s compacted: %d messages summarized",
            conversation.id,
            len(new_to_summarize),
        )
        return True

    def _summarize(self, previous_summary: str | None, new_messages: list[Message]) -> str:
        transcript_lines = []
        if previous_summary:
            transcript_lines.append(f"[Resumo anterior]\n{previous_summary}\n")
        transcript_lines.append("[Mensagens novas a integrar]")
        for m in new_messages:
            role = "Usuario" if m.role == MessageRole.USER else "Assistente"
            transcript_lines.append(f"{role}: {m.content}")

        messages = [
            {"role": "system", "content": SUMMARY_SYSTEM_PROMPT},
            {"role": "user", "content": "\n".join(transcript_lines)},
        ]
        return self._codex.chat(messages).strip()
