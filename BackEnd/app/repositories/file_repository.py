from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import File, FileStatus


class FileRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(
        self,
        *,
        user_id: int,
        original_name: str,
        mime_type: str,
        extension: str,
        size_bytes: int,
        storage_path: str,
    ) -> File:
        file = File(
            user_id=user_id,
            original_name=original_name,
            mime_type=mime_type,
            extension=extension,
            size_bytes=size_bytes,
            storage_path=storage_path,
            status=FileStatus.PENDING,
        )
        self.db.add(file)
        self.db.commit()
        self.db.refresh(file)
        return file

    def get_for_user(self, *, file_id: int, user_id: int) -> File | None:
        stmt = select(File).where(File.id == file_id, File.user_id == user_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def list_for_user(self, user_id: int) -> list[File]:
        stmt = select(File).where(File.user_id == user_id).order_by(File.created_at.desc())
        return list(self.db.execute(stmt).scalars())

    def list_by_ids_for_user(self, *, ids: list[int], user_id: int) -> list[File]:
        if not ids:
            return []
        stmt = select(File).where(File.id.in_(ids), File.user_id == user_id)
        return list(self.db.execute(stmt).scalars())

    def update_status(self, file: File, status: FileStatus, error: str | None = None) -> File:
        file.status = status
        file.error_message = error
        self.db.commit()
        self.db.refresh(file)
        return file

    def delete(self, file: File) -> None:
        self.db.delete(file)
        self.db.commit()
