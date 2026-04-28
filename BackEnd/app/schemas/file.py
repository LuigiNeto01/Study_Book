from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.file import FileStatus


class FileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    original_name: str
    mime_type: str
    extension: str
    size_bytes: int
    storage_path: str
    status: FileStatus
    error_message: str | None = None
    created_at: datetime
