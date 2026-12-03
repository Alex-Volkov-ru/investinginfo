from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator, model_validator
from sqlalchemy.orm import Session

from app.backend.core.auth import get_current_user, get_staff_user
from app.backend.core.security import encrypt_token, verify_password
from app.backend.core.constants import (
    ERROR_USER_NOT_FOUND,
    HTTP_404_NOT_FOUND,
    HTTP_400_BAD_REQUEST,
    HTTP_401_UNAUTHORIZED,
    ERROR_USER_EXISTS,
    HTTP_409_CONFLICT,
)
from app.backend.core.validators import validate_email
from app.backend.db.session import get_db
from app.backend.models.user import User
from app.backend.services.admin_audit import log_admin_action

router = APIRouter()


class UserMeOut(BaseModel):
    id: int
    email: str
    full_name: str
    tg_username: Optional[str] = None
    has_tinkoff: bool = False
    is_staff: bool = False


class TokenUpdateIn(BaseModel):
    tinkoff_token: Optional[str] = None


class UserNameUpdateIn(BaseModel):
    full_name: Optional[str] = None
    tg_username: Optional[str] = None  # backward-compat for older clients

    @model_validator(mode="after")
    def ensure_name_exists(self):
        if self.full_name or self.tg_username:
            return self
        raise ValueError("Имя обязательно")

    @field_validator("full_name")
    @classmethod
    def full_name_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        value = v.strip()
        if len(value) < 2:
            raise ValueError("Имя: минимум 2 символа")
        if len(value) > 80:
            raise ValueError("Имя: максимум 80 символов")
        return value

    @property
    def resolved_name(self) -> str:
        return (self.full_name or self.tg_username or "").strip()


class UserEmailUpdateIn(BaseModel):
    email: str
    current_password: str

    @field_validator("email")
    @classmethod
    def email_valid(cls, v: str) -> str:
        return validate_email(v)


class AdminEmailUpdateIn(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def email_valid(cls, v: str) -> str:
        return validate_email(v)


class UserListOut(BaseModel):
    id: int
    email: str
    full_name: str
    tg_username: Optional[str] = None
    is_staff: bool = False
    created_at: datetime
    last_login_at: Optional[datetime] = None


class StaffToggleIn(BaseModel):
    user_id: int
    is_staff: bool


@router.get("/me", response_model=UserMeOut)
def me(user: User = Depends(get_current_user)):
    return UserMeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        tg_username=user.tg_username,
        has_tinkoff=user.has_tinkoff_token,
        is_staff=user.is_staff,
    )


@router.put("/me/token", response_model=UserMeOut)
def update_token(payload: TokenUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.tinkoff_token:
        user.tinkoff_token_enc = encrypt_token(payload.tinkoff_token.strip())
    else:
        user.tinkoff_token_enc = None
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserMeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        tg_username=user.tg_username,
        has_tinkoff=user.has_tinkoff_token,
        is_staff=user.is_staff,
    )


@router.put("/me/name", response_model=UserMeOut)
def update_name(payload: UserNameUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.full_name = payload.resolved_name
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserMeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        tg_username=user.tg_username,
        has_tinkoff=user.has_tinkoff_token,
        is_staff=user.is_staff,
    )


@router.put("/me/email", response_model=UserMeOut)
def update_email(payload: UserEmailUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(HTTP_401_UNAUTHORIZED, "Неверный пароль")
    existing = db.query(User).filter(User.email == payload.email, User.id != user.id).first()
    if existing:
        raise HTTPException(HTTP_409_CONFLICT, ERROR_USER_EXISTS)
    user.email = payload.email
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserMeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        tg_username=user.tg_username,
        has_tinkoff=user.has_tinkoff_token,
        is_staff=user.is_staff,
    )


@router.get("/list", response_model=list[UserListOut])
def list_users(
    admin: User = Depends(get_staff_user),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        UserListOut(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            tg_username=u.tg_username,
            is_staff=u.is_staff,
            created_at=u.created_at or datetime.utcnow(),
            last_login_at=u.last_login_at,
        )
        for u in users
    ]


@router.put("/toggle-staff", response_model=UserListOut)
def toggle_staff(
    payload: StaffToggleIn,
    admin: User = Depends(get_staff_user),
    db: Session = Depends(get_db),
):
    target_user = db.query(User).filter(User.id == payload.user_id).first()
    if not target_user:
        raise HTTPException(HTTP_404_NOT_FOUND, ERROR_USER_NOT_FOUND)

    if not payload.is_staff and target_user.is_staff:
        staff_count = db.query(User).filter(User.is_staff.is_(True)).count()
        if staff_count <= 1:
            raise HTTPException(HTTP_400_BAD_REQUEST, "Нельзя снять права у последнего администратора")

    target_user.is_staff = payload.is_staff
    db.add(target_user)
    db.commit()
    db.refresh(target_user)

    log_admin_action(db, admin, "toggle_staff", target_user.id, {"is_staff": payload.is_staff})

    return UserListOut(
        id=target_user.id,
        email=target_user.email,
        full_name=target_user.full_name,
        tg_username=target_user.tg_username,
        is_staff=target_user.is_staff,
        created_at=target_user.created_at or datetime.utcnow(),
        last_login_at=target_user.last_login_at,
    )


@router.put("/{user_id}/name", response_model=UserListOut)
def admin_update_name(
    user_id: int,
    payload: UserNameUpdateIn,
    admin: User = Depends(get_staff_user),
    db: Session = Depends(get_db),
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(HTTP_404_NOT_FOUND, ERROR_USER_NOT_FOUND)

    target_user.full_name = payload.resolved_name
    db.add(target_user)
    db.commit()
    db.refresh(target_user)

    log_admin_action(db, admin, "update_name", target_user.id, {"name": payload.resolved_name})

    return UserListOut(
        id=target_user.id,
        email=target_user.email,
        full_name=target_user.full_name,
        tg_username=target_user.tg_username,
        is_staff=target_user.is_staff,
        created_at=target_user.created_at or datetime.utcnow(),
        last_login_at=target_user.last_login_at,
    )


@router.put("/{user_id}/email", response_model=UserListOut)
def admin_update_email(
    user_id: int,
    payload: AdminEmailUpdateIn,
    admin: User = Depends(get_staff_user),
    db: Session = Depends(get_db),
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(HTTP_404_NOT_FOUND, ERROR_USER_NOT_FOUND)

    existing = db.query(User).filter(User.email == payload.email, User.id != user_id).first()
    if existing:
        raise HTTPException(HTTP_409_CONFLICT, ERROR_USER_EXISTS)

    target_user.email = payload.email
    db.add(target_user)
    db.commit()
    db.refresh(target_user)

    log_admin_action(db, admin, "update_email", target_user.id, {"email": payload.email})

    return UserListOut(
        id=target_user.id,
        email=target_user.email,
        full_name=target_user.full_name,
        tg_username=target_user.tg_username,
        is_staff=target_user.is_staff,
        created_at=target_user.created_at or datetime.utcnow(),
        last_login_at=target_user.last_login_at,
    )
