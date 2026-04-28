from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field


class ResponseStyle(str, Enum):
    DIRETO = "direto"
    DIDATICO = "didatico"
    TECNICO = "tecnico"
    RESUMIDO = "resumido"
    DETALHADO = "detalhado"
    CASUAL = "casual"


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    response_style: ResponseStyle = ResponseStyle.DIRETO


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    response_style: ResponseStyle | None = None


class ConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    response_style: str
    summary: str | None
    created_at: datetime
    updated_at: datetime


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    role: str
    content: str
    created_at: datetime


class ConversationDetail(ConversationResponse):
    messages: list[MessageResponse]


class ChatMessageRequest(BaseModel):
    conversation_id: int | None = None
    message: str = Field(min_length=1, max_length=8000)
    file_ids: list[int] = Field(default_factory=list)
    response_style: ResponseStyle | None = None


class ChatMessageResponse(BaseModel):
    conversation_id: int
    user_message: MessageResponse
    assistant_message: MessageResponse
    used_chunk_ids: list[int]
    summary_updated: bool
