from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import FileChunk


class ChunkRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def bulk_create(self, chunks: list[FileChunk]) -> None:
        if not chunks:
            return
        self.db.add_all(chunks)
        self.db.commit()

    def delete_by_file(self, file_id: int) -> None:
        self.db.execute(delete(FileChunk).where(FileChunk.file_id == file_id))
        self.db.commit()

    def search_similar(
        self,
        *,
        embedding: list[float],
        user_id: int,
        file_ids: list[int],
        top_k: int,
    ) -> list[tuple[FileChunk, float]]:
        if not file_ids:
            return []
        distance = FileChunk.embedding.cosine_distance(embedding)
        stmt = (
            select(FileChunk, distance.label("distance"))
            .where(FileChunk.user_id == user_id, FileChunk.file_id.in_(file_ids))
            .order_by(distance.asc())
            .limit(top_k)
        )
        rows = self.db.execute(stmt).all()
        return [(row[0], float(row[1])) for row in rows]
