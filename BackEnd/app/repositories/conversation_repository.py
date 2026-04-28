from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Conversation


class ConversationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, *, user_id: int, title: str, response_style: str) -> Conversation:
        conv = Conversation(user_id=user_id, title=title, response_style=response_style)
        self.db.add(conv)
        self.db.commit()
        self.db.refresh(conv)
        return conv

    def get_for_user(self, *, conversation_id: int, user_id: int) -> Conversation | None:
        stmt = select(Conversation).where(
            Conversation.id == conversation_id, Conversation.user_id == user_id
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def get_for_user_with_messages(self, *, conversation_id: int, user_id: int) -> Conversation | None:
        stmt = (
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(Conversation.id == conversation_id, Conversation.user_id == user_id)
        )
        return self.db.execute(stmt).scalar_one_or_none()

    def list_for_user(self, user_id: int) -> list[Conversation]:
        stmt = (
            select(Conversation)
            .where(Conversation.user_id == user_id)
            .order_by(Conversation.updated_at.desc())
        )
        return list(self.db.execute(stmt).scalars())

    def save(self, conv: Conversation) -> Conversation:
        self.db.commit()
        self.db.refresh(conv)
        return conv

    def delete(self, conv: Conversation) -> None:
        self.db.delete(conv)
        self.db.commit()
