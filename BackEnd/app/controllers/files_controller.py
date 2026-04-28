from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.middlewares.auth_middleware import get_current_user
from app.models import User
from app.schemas.file import FileResponse
from app.services.file_service import FileService


router = APIRouter(prefix="/files", tags=["files"])


@router.post("/upload", response_model=FileResponse, status_code=status.HTTP_201_CREATED)
def upload_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FileResponse:
    saved = FileService(db).upload(user_id=current_user.id, upload=file)
    return FileResponse.model_validate(saved)


@router.get("", response_model=list[FileResponse])
def list_files(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[FileResponse]:
    files = FileService(db).list_user_files(current_user.id)
    return [FileResponse.model_validate(f) for f in files]


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    FileService(db).delete_file(user_id=current_user.id, file_id=file_id)
