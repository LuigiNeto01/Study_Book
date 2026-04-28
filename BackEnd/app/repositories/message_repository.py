from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Message, MessageRole


class MessageRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(
        self,
        *,
        conversation_id: int,
        role: MessageRole,
        content: str,
        token_count: int = 0,
    ) -> Message:
        msg = Message(
            conversation_id=conversation_id,
            role=role,
            content=content,
            token_count=token_count,
        )
        self.db.add(msg)
        self.db.commit()
        self.db.refresh(msg)
        return msg

    def list_by_conversation(self, conversation_id: int) -> list[Message]:
        stmt = (
            select(Message)
            .where(Message.conversation_id == conversation_id)
            .order_by(Message.id.asc())
        )
        return list(self.db.execute(stmt).scalars())

    def list_after(self, conversation_id: int, after_id: int) -> list[Message]:
        stmt = (
            select(Message)
            .where(Message.conversation_id == conversation_id, Message.id > after_id)
            .order_by(Message.id.asc())
        )
        return list(self.db.execute(stmt).scalars())

    def count(self, conversation_id: int) -> int:
        stmt = select(Message).where(Message.conversation_id == conversation_id)
        return len(list(self.db.execute(stmt).scalars()))
