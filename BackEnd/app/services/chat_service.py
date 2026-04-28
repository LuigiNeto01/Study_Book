from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.lib.codex_bridge_client import CodexBridgeError, get_codex_bridge_client
from app.models import Conversation, File, FileChunk, Message, MessageRole
from app.repositories.chunk_repository import ChunkRepository
from app.repositories.conversation_repository import ConversationRepository
from app.repositories.file_repository import FileRepository
from app.repositories.message_repository import MessageRepository
from app.schemas.conversation import (
    ChatMessageRequest,
    ChatMessageResponse,
    ConversationCreate,
    ConversationUpdate,
    MessageResponse,
    ResponseStyle,
)
from app.services.compaction_service import CompactionService
from app.services.embedding_service import EmbeddingService
from app.utils.logger import get_logger


logger = get_logger(__name__)


STYLE_INSTRUCTIONS: dict[str, str] = {
    "direto": "Responda de forma direta e objetiva, com no maximo um paragrafo por ideia.",
    "didatico": "Responda de forma didatica, explicando passo a passo, com exemplos quando uteis.",
    "tecnico": "Responda de forma tecnica e precisa, usando terminologia adequada e referenciando conceitos.",
    "resumido": "Responda de forma extremamente resumida, em poucas linhas e bullets curtos quando possivel.",
    "detalhado": "Responda de forma detalhada e completa, cobrindo nuances, exemplos e exceções.",
    "casual": "Responda de forma casual e amigavel, em tom conversacional, sem perder a precisao.",
}


BASE_SYSTEM_PROMPT = (
    "Voce e um assistente de estudo que conversa em pt-BR. "
    "Sempre responda em **Markdown bem formatado**, usando titulos, listas e blocos de codigo quando fizer sentido. "
    "Se a resposta depender do contexto fornecido pelos arquivos do usuario, baseie-se nele. "
    "Se a informacao nao estiver no contexto, diga claramente que nao encontrou no material e responda com seu conhecimento geral, sem inventar fatos especificos."
)


class ChatService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.conversations = ConversationRepository(db)
        self.messages = MessageRepository(db)
        self.chunks = ChunkRepository(db)
        self.files = FileRepository(db)
        self.embeddings = EmbeddingService()
        self.compaction = CompactionService(db)
        self._codex = get_codex_bridge_client()

    # ---------- conversation CRUD ----------

    def create_conversation(self, *, user_id: int, payload: ConversationCreate) -> Conversation:
        return self.conversations.create(
            user_id=user_id,
            title=(payload.title or "Nova conversa").strip()[:255],
            response_style=payload.response_style.value,
        )

    def list_conversations(self, user_id: int) -> list[Conversation]:
        return self.conversations.list_for_user(user_id)

    def get_conversation(self, *, user_id: int, conversation_id: int) -> Conversation:
        conv = self.conversations.get_for_user_with_messages(
            conversation_id=conversation_id, user_id=user_id
        )
        if not conv:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversa nao encontrada")
        return conv

    def update_conversation(
        self, *, user_id: int, conversation_id: int, payload: ConversationUpdate
    ) -> Conversation:
        conv = self._get_owned(conversation_id, user_id)
        if payload.title is not None:
            conv.title = payload.title.strip()[:255] or conv.title
        if payload.response_style is not None:
            conv.response_style = payload.response_style.value
        return self.conversations.save(conv)

    def delete_conversation(self, *, user_id: int, conversation_id: int) -> None:
        conv = self._get_owned(conversation_id, user_id)
        self.conversations.delete(conv)

    # ---------- chat ----------

    def send_message(self, *, user_id: int, payload: ChatMessageRequest) -> ChatMessageResponse:
        conv = self._resolve_conversation(user_id=user_id, payload=payload)
        if payload.response_style is not None:
            conv.response_style = payload.response_style.value
            self.conversations.save(conv)

        selected_files = self._validate_file_ids(user_id=user_id, file_ids=payload.file_ids)

        user_message = self.messages.create(
            conversation_id=conv.id,
            role=MessageRole.USER,
            content=payload.message,
            token_count=self.embeddings.count_tokens(payload.message),
        )

        retrieved = self._retrieve_context(
            query=payload.message,
            user_id=user_id,
            file_ids=[f.id for f in selected_files],
        )

        prompt_messages = self._build_prompt(
            conversation=conv,
            latest_user_message=payload.message,
            selected_files=selected_files,
            retrieved=retrieved,
        )

        try:
            answer = self._codex.chat(prompt_messages)
        except CodexBridgeError as exc:
            logger.exception("Codex Bridge call failed for conversation %s", conv.id)
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Falha ao consultar codex-bridge: {exc}") from exc
        except Exception as exc:
            logger.exception("Unexpected error from codex-bridge for conversation %s", conv.id)
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Falha ao consultar codex-bridge: {exc}") from exc

        if not answer.strip():
            answer = "_Nao consegui gerar uma resposta. Tente reformular a pergunta._"

        assistant_message = self.messages.create(
            conversation_id=conv.id,
            role=MessageRole.ASSISTANT,
            content=answer,
            token_count=self.embeddings.count_tokens(answer),
        )

        summary_updated = False
        try:
            summary_updated = self.compaction.maybe_compact(conv)
        except Exception:
            logger.exception("Compaction failed for conversation %s", conv.id)

        return ChatMessageResponse(
            conversation_id=conv.id,
            user_message=MessageResponse.model_validate(user_message),
            assistant_message=MessageResponse.model_validate(assistant_message),
            used_chunk_ids=[c.id for c, _ in retrieved],
            summary_updated=summary_updated,
        )

    # ---------- helpers ----------

    def _get_owned(self, conversation_id: int, user_id: int) -> Conversation:
        conv = self.conversations.get_for_user(conversation_id=conversation_id, user_id=user_id)
        if not conv:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversa nao encontrada")
        return conv

    def _resolve_conversation(self, *, user_id: int, payload: ChatMessageRequest) -> Conversation:
        if payload.conversation_id is not None:
            return self._get_owned(payload.conversation_id, user_id)
        return self.conversations.create(
            user_id=user_id,
            title=payload.message.strip()[:60] or "Nova conversa",
            response_style=(payload.response_style or ResponseStyle.DIRETO).value,
        )

    def _validate_file_ids(self, *, user_id: int, file_ids: list[int]) -> list[File]:
        if not file_ids:
            return []
        files = self.files.list_by_ids_for_user(ids=file_ids, user_id=user_id)
        found_ids = {f.id for f in files}
        missing = set(file_ids) - found_ids
        if missing:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Arquivos nao encontrados ou nao pertencem ao usuario: {sorted(missing)}",
            )
        return files

    def _retrieve_context(
        self, *, query: str, user_id: int, file_ids: list[int]
    ) -> list[tuple[FileChunk, float]]:
        if not file_ids:
            logger.info("RAG: nenhum file_id enviado, sem busca de contexto")
            return []
        try:
            embedding = self.embeddings.embed_query(query)
        except Exception:
            logger.exception("Failed to embed query")
            return []
        results = self.chunks.search_similar(
            embedding=embedding,
            user_id=user_id,
            file_ids=file_ids,
            top_k=settings.top_k_chunks,
        )
        if not results:
            logger.warning(
                "RAG: nenhum chunk encontrado para file_ids=%s (arquivos podem nao ter chunks indexados)",
                file_ids,
            )
        else:
            logger.info(
                "RAG: %d chunks recuperados (file_ids=%s, distances=%s)",
                len(results),
                file_ids,
                [f"{d:.3f}" for _, d in results],
            )
        return results

    def _build_prompt(
        self,
        *,
        conversation: Conversation,
        latest_user_message: str,
        selected_files: list[File],
        retrieved: list[tuple[FileChunk, float]],
    ) -> list[dict[str, str]]:
        style_instruction = STYLE_INSTRUCTIONS.get(
            conversation.response_style, STYLE_INSTRUCTIONS["direto"]
        )
        system_parts = [BASE_SYSTEM_PROMPT, f"Estilo de resposta solicitado: {style_instruction}"]

        if conversation.summary:
            system_parts.append(
                "Resumo do historico anterior desta conversa (use como memoria):\n"
                + conversation.summary
            )

        prompt: list[dict[str, str]] = [{"role": "system", "content": "\n\n".join(system_parts)}]

        # Historico anterior, exceto a ultima mensagem do usuario — ela sera reinjetada
        # logo abaixo, junto com os trechos dos arquivos como conteudo fornecido pelo usuario.
        recent = self._recent_messages(conversation)
        if recent and recent[-1].role == MessageRole.USER:
            recent_history = recent[:-1]
        else:
            recent_history = recent
        for m in recent_history:
            if m.role == MessageRole.SYSTEM:
                continue
            prompt.append({"role": m.role.value, "content": m.content})

        prompt.append({
            "role": "user",
            "content": self._compose_user_turn(latest_user_message, selected_files, retrieved),
        })
        return prompt

    @staticmethod
    def _compose_user_turn(
        message: str,
        selected_files: list[File],
        retrieved: list[tuple[FileChunk, float]],
    ) -> str:
        """Combina metadados dos arquivos selecionados + trechos recuperados + a pergunta.

        O conteudo vai na mensagem do usuario (e nao no system) porque o codex-bridge,
        em modo chat, prepende sua propria instrucao dizendo para o modelo NAO afirmar que
        inspecionou arquivos. Colocando aqui, e tratado como texto que o proprio usuario
        forneceu, contornando essa restricao.

        Sempre que houver `selected_files` injetamos a lista de arquivos com seus metadados
        — assim o modelo consegue responder perguntas-meta como "quais arquivos voce tem?"
        ou "qual o tamanho do arquivo X?" mesmo quando o RAG por similaridade retorna 0.
        """
        if not selected_files and not retrieved:
            return message

        sections: list[str] = []

        if selected_files:
            file_lines = []
            for f in selected_files:
                size_kb = f.size_bytes / 1024
                file_lines.append(
                    f'- "{f.original_name}" (id={f.id}, tipo={f.extension}, '
                    f"tamanho={size_kb:.1f} KB, status={f.status.value})"
                )
            sections.append(
                "Arquivos que o usuario anexou a esta mensagem:\n" + "\n".join(file_lines)
            )

        if retrieved:
            blocks = []
            for chunk, distance in retrieved:
                file_name = chunk.file.original_name if chunk.file else f"file#{chunk.file_id}"
                blocks.append(
                    f'### Arquivo "{file_name}" — trecho {chunk.chunk_index} (distance={distance:.3f})\n'
                    f"{chunk.content}"
                )
            sections.append(
                "Trechos relevantes extraidos desses arquivos (recuperados por similaridade "
                "com a pergunta do usuario):\n\n" + "\n\n---\n\n".join(blocks)
            )
        elif selected_files:
            sections.append(
                "Nenhum trecho com similaridade alta foi recuperado para esta pergunta especifica, "
                "mas os arquivos acima estao disponiveis no contexto da conversa."
            )

        instructions = (
            "Use as informacoes acima como contexto fornecido pelo usuario. "
            "Para perguntas sobre o conteudo, baseie-se nos trechos e cite o nome do arquivo. "
            "Para perguntas sobre os arquivos em si (quais sao, quantos, tamanho, tipo), "
            "use a lista de metadados. Nunca diga que nao tem acesso aos arquivos: voce tem, "
            "eles estao listados acima."
        )

        return (
            "<contexto-do-usuario>\n"
            + "\n\n".join(sections)
            + "\n\n"
            + instructions
            + "\n</contexto-do-usuario>\n\n"
            f"Pergunta: {message}"
        )

    def _recent_messages(self, conversation: Conversation) -> list[Message]:
        all_messages = self.messages.list_by_conversation(conversation.id)
        if conversation.summary_until_message_id:
            return [m for m in all_messages if m.id > conversation.summary_until_message_id]
        keep = max(settings.compact_keep_recent, 4)
        return all_messages[-keep * 2 :] if len(all_messages) > keep * 2 else all_messages
