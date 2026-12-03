from __future__ import annotations

from typing import List, Optional, Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, StringConstraints
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.backend.core.auth import get_current_user
from app.backend.core.constants import (
    CATEGORY_NAME_MIN_LENGTH,
    CATEGORY_NAME_MAX_LENGTH,
    CATEGORY_KIND_MIN_LENGTH,
    CATEGORY_KIND_MAX_LENGTH,
    ERROR_CATEGORY_NOT_FOUND,
    ERROR_CATEGORY_EXISTS,
    HTTP_400_BAD_REQUEST,
    HTTP_404_NOT_FOUND,
    HTTP_409_CONFLICT,
)
from app.backend.db.session import get_db
from app.backend.models.user import User
from app.backend.models.budget import BudgetCategory

router = APIRouter(prefix="/budget/categories", tags=["budget: categories"])

NameStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=CATEGORY_NAME_MIN_LENGTH, max_length=CATEGORY_NAME_MAX_LENGTH)]
KindStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=CATEGORY_KIND_MIN_LENGTH, max_length=CATEGORY_KIND_MAX_LENGTH)]  # income/expense

class CategoryOut(BaseModel):
    id: int
    kind: str
    name: str
    parent_id: Optional[int] = None
    is_active: bool
    monthly_limit: Optional[float] = None

class CategoryCreate(BaseModel):
    kind: KindStr
    name: NameStr
    parent_id: Optional[int] = None
    monthly_limit: Optional[float] = None

class CategoryUpdate(BaseModel):
    name: Optional[NameStr] = None
    parent_id: Optional[int] = None
    monthly_limit: Optional[float] = None


def _ensure_parent(
    db: Session,
    user_id: int,
    parent_id: Optional[int],
    category_id: Optional[int] = None,
) -> None:
    """Родитель должен существовать у того же пользователя и не быть самой категорией."""
    if parent_id is None:
        return
    if category_id is not None and parent_id == category_id:
        raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail="Некорректная родительская категория")
    owns_parent = db.execute(
        select(BudgetCategory.id).where(
            BudgetCategory.id == parent_id,
            BudgetCategory.user_id == user_id,
        )
    ).scalar_one_or_none()
    if owns_parent is None:
        raise HTTPException(status_code=HTTP_400_BAD_REQUEST, detail="Некорректная родительская категория")

@router.get("", response_model=List[CategoryOut])
def list_categories(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    only_active: bool = Query(True),
):
    q = select(BudgetCategory).where(BudgetCategory.user_id == user.id)
    if only_active:
        q = q.where(BudgetCategory.is_active.is_(True))
    rows = db.execute(q.order_by(BudgetCategory.kind, BudgetCategory.name)).scalars().all()
    return [
        CategoryOut(
            id=r.id, kind=r.kind, name=r.name, parent_id=r.parent_id, is_active=r.is_active,
            monthly_limit=float(r.monthly_limit) if r.monthly_limit is not None else None
        ) for r in rows
    ]


@router.post("", response_model=CategoryOut, status_code=201)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    exists = db.execute(
        select(BudgetCategory)
        .where(
            BudgetCategory.user_id == user.id,
            BudgetCategory.kind == payload.kind,
            BudgetCategory.name == payload.name,
            BudgetCategory.is_active == True,  # Проверяем только активные категории
        )
        .limit(1)
    ).first()
    if exists:
        raise HTTPException(status_code=HTTP_409_CONFLICT, detail=ERROR_CATEGORY_EXISTS)

    _ensure_parent(db, user.id, payload.parent_id)

    cat = BudgetCategory(
        user_id=user.id,
        kind=payload.kind,
        name=payload.name,
        parent_id=payload.parent_id,
        is_active=True,
        monthly_limit=payload.monthly_limit,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return CategoryOut(
        id=cat.id, kind=cat.kind, name=cat.name, parent_id=cat.parent_id, is_active=cat.is_active,
        monthly_limit=float(cat.monthly_limit) if cat.monthly_limit is not None else None
    )


@router.put("/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    cat = db.get(BudgetCategory, category_id)
    if not cat or cat.user_id != user.id:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ERROR_CATEGORY_NOT_FOUND)

    if payload.name is not None:
        cat.name = payload.name
    if "parent_id" in payload.model_fields_set and payload.parent_id != cat.parent_id:
        _ensure_parent(db, user.id, payload.parent_id, category_id=cat.id)
        cat.parent_id = payload.parent_id
    if payload.monthly_limit is not None:
        cat.monthly_limit = payload.monthly_limit

    db.commit()
    db.refresh(cat)
    return CategoryOut(
        id=cat.id, kind=cat.kind, name=cat.name, parent_id=cat.parent_id, is_active=cat.is_active,
        monthly_limit=float(cat.monthly_limit) if cat.monthly_limit is not None else None
    )


@router.delete("/{category_id}", status_code=204)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    cat = db.get(BudgetCategory, category_id)
    if not cat or cat.user_id != user.id:
        raise HTTPException(status_code=HTTP_404_NOT_FOUND, detail=ERROR_CATEGORY_NOT_FOUND)

    cat.is_active = False
    db.commit()
    return None
