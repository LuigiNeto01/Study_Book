from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.lib.hashing import hash_password, verify_password
from app.lib.jwt import create_access_token
from app.models import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, TokenResponse, UserResponse


class AuthService:
    def __init__(self, db: Session) -> None:
        self.users = UserRepository(db)

    def register(self, payload: RegisterRequest) -> AuthResponse:
        if self.users.get_by_email(payload.email):
            raise HTTPException(status.HTTP_409_CONFLICT, "E-mail ja cadastrado")
        user = self.users.create(
            name=payload.name.strip(),
            email=payload.email,
            password_hash=hash_password(payload.password),
        )
        return self._build_auth_response(user)

    def login(self, payload: LoginRequest) -> AuthResponse:
        user = self.users.get_by_email(payload.email)
        if not user or not verify_password(payload.password, user.password_hash):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Credenciais invalidas")
        return self._build_auth_response(user)

    def _build_auth_response(self, user: User) -> AuthResponse:
        token = create_access_token(subject=user.id)
        return AuthResponse(
            user=UserResponse.model_validate(user),
            token=TokenResponse(
                access_token=token,
                expires_in=settings.jwt_expires_minutes * 60,
            ),
        )
