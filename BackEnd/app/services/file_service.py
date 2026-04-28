from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import settings
from app.models import File, FileChunk, FileStatus
from app.repositories.chunk_repository import ChunkRepository
from app.repositories.file_repository import FileRepository
from app.services.embedding_service import EmbeddingService
from app.services.extraction_service import ExtractionError, ExtractionService
from app.utils.logger import get_logger
from app.utils.text import safe_filename


logger = get_logger(__name__)


class FileService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.files = FileRepository(db)
        self.chunks = ChunkRepository(db)
        self.extraction = ExtractionService()
        self.embeddings = EmbeddingService()

    def upload(self, *, user_id: int, upload: UploadFile) -> File:
        ext = self._validate_and_get_extension(upload)
        size = self._validate_size(upload)
        storage_path = self._persist_file(user_id=user_id, upload=upload, extension=ext)

        file = self.files.create(
            user_id=user_id,
            original_name=upload.filename or f"file.{ext}",
            mime_type=upload.content_type or "application/octet-stream",
            extension=ext,
            size_bytes=size,
            storage_path=str(storage_path),
        )
        try:
            self._process(file)
        except Exception as exc:
            logger.exception("File processing failed for file_id=%s", file.id)
            self.files.update_status(file, FileStatus.FAILED, error=str(exc))
        return file

    def list_user_files(self, user_id: int) -> list[File]:
        return self.files.list_for_user(user_id)

    def delete_file(self, *, user_id: int, file_id: int) -> None:
        file = self.files.get_for_user(file_id=file_id, user_id=user_id)
        if not file:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Arquivo nao encontrado")
        try:
            Path(file.storage_path).unlink(missing_ok=True)
        except Exception:
            logger.warning("Could not delete storage file %s", file.storage_path)
        self.files.delete(file)

    def _validate_and_get_extension(self, upload: UploadFile) -> str:
        if not upload.filename:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Arquivo sem nome")
        ext = Path(upload.filename).suffix.lower().lstrip(".")
        if ext not in settings.allowed_extensions_set:
            raise HTTPException(
                status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                f"Extensao nao permitida. Permitidas: {sorted(settings.allowed_extensions_set)}",
            )
        return ext

    def _validate_size(self, upload: UploadFile) -> int:
        upload.file.seek(0, 2)
        size = upload.file.tell()
        upload.file.seek(0)
        if size <= 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Arquivo vazio")
        if size > settings.max_upload_size_bytes:
            raise HTTPException(
                status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                f"Arquivo excede o limite de {settings.max_upload_size_mb}MB",
            )
        return size

    def _persist_file(self, *, user_id: int, upload: UploadFile, extension: str) -> Path:
        upload_dir = Path(settings.upload_dir) / str(user_id)
        upload_dir.mkdir(parents=True, exist_ok=True)
        unique = f"{uuid.uuid4().hex}_{safe_filename(upload.filename or 'file')}"
        if not unique.lower().endswith(f".{extension}"):
            unique = f"{unique}.{extension}"
        target = upload_dir / unique
        with target.open("wb") as out:
            shutil.copyfileobj(upload.file, out)
        return target

    def _process(self, file: File) -> None:
        self.files.update_status(file, FileStatus.PROCESSING)
        text = self.extraction.extract(file.storage_path, file.extension)
        chunks = self.embeddings.chunk_text(text)
        if not chunks:
            raise ExtractionError("Nao foi possivel gerar chunks do arquivo")

        embeddings = self.embeddings.embed_chunks(chunks)
        if len(embeddings) != len(chunks):
            raise RuntimeError("Inconsistencia entre chunks e embeddings")

        records = [
            FileChunk(
                file_id=file.id,
                user_id=file.user_id,
                chunk_index=i,
                content=chunk,
                token_count=self.embeddings.count_tokens(chunk),
                embedding=emb,
            )
            for i, (chunk, emb) in enumerate(zip(chunks, embeddings, strict=True))
        ]
        self.chunks.delete_by_file(file.id)
        self.chunks.bulk_create(records)
        self.files.update_status(file, FileStatus.READY)
        logger.info("File %s processed: %d chunks", file.id, len(records))
