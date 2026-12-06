from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Dict, List

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.backend.core.auth import get_current_user
from app.backend.db.session import get_db
from app.backend.models.user import User
from app.backend.models.portfolio import Portfolio, Position
from app.backend.models.instrument import Instrument
from app.backend.models.budget import BudgetObligation
from app.backend.api.budget_summary import month_summary

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

TOP_ASSETS_LIMIT = 5
UPCOMING_LIMIT = 3


# ===== Schemas =====

class InvestmentTopItem(BaseModel):
    figi: str
    ticker: str | None = None
    name: str | None = None
    value: float
    share_pct: float


class InvestmentsBlock(BaseModel):
    portfolio_count: int
    # Оценка стоимости позиций по средней цене покупки (quantity * avg_price).
    # Текущие рыночные котировки на бэкенде не подтягиваются — они идут
    # отдельным маршрутом через Tinkoff API на фронтенде.
    total_value: float
    top_assets: List[InvestmentTopItem]


class BudgetBlock(BaseModel):
    month: str  # YYYY-MM
    income_total: float
    expense_total: float
    net_total: float


class ObligationUpcomingItem(BaseModel):
    id: int
    title: str
    due_date: date
    amount: float
    currency: str


class ObligationsBlock(BaseModel):
    open_count: int
    open_balances: Dict[str, float]  # остаток по каждой валюте
    upcoming: List[ObligationUpcomingItem]  # ближайшие непросроченные платежи


class DashboardSummaryOut(BaseModel):
    investments: InvestmentsBlock
    budget: BudgetBlock
    obligations: ObligationsBlock


# ===== Helpers =====

def _investments_block(db: Session, user: User) -> InvestmentsBlock:
    portfolios = db.scalars(
        select(Portfolio).where(Portfolio.user_id == user.id)
    ).all()
    portfolio_ids = [p.id for p in portfolios]
    if not portfolio_ids:
        return InvestmentsBlock(portfolio_count=0, total_value=0.0, top_assets=[])

    rows = db.execute(
        select(Position, Instrument)
        .join(Instrument, Instrument.figi == Position.figi, isouter=True)
        .where(Position.portfolio_id.in_(portfolio_ids))
    ).all()

    # Агрегируем позиции по инструменту: суммарное количество и средняя цена
    agg: Dict[str, dict] = {}
    for pos, inst in rows:
        qty = float(pos.quantity or 0)
        if qty <= 0:
            continue
        entry = agg.setdefault(
            pos.figi,
            {"quantity": 0.0, "value": 0.0, "ticker": None, "name": None},
        )
        entry["quantity"] += qty
        entry["value"] += qty * float(pos.avg_price or 0)
        if inst is not None:
            entry["ticker"] = inst.ticker
            entry["name"] = inst.name

    total_value = sum(item["value"] for item in agg.values())
    top_assets = sorted(agg.items(), key=lambda kv: kv[1]["value"], reverse=True)[
        :TOP_ASSETS_LIMIT
    ]
    top_out = [
        InvestmentTopItem(
            figi=figi,
            ticker=item["ticker"],
            name=item["name"],
            value=round(item["value"], 2),
            share_pct=round(item["value"] / total_value * 100, 1) if total_value else 0.0,
        )
        for figi, item in top_assets
    ]

    return InvestmentsBlock(
        portfolio_count=len(portfolio_ids),
        total_value=round(total_value, 2),
        top_assets=top_out,
    )


def _budget_block(user: User, db: Session) -> BudgetBlock:
    # Переиспользуем готовую сводку за текущий календарный месяц
    today = date.today()
    summary = month_summary(
        date_from=today.replace(day=1).isoformat(),
        date_to=None,
        db=db,
        user=user,
    )
    return BudgetBlock(
        month=today.strftime("%Y-%m"),
        income_total=summary.income_total,
        expense_total=summary.expense_total,
        net_total=summary.net_total,
    )


def _obligations_block(db: Session, user: User) -> ObligationsBlock:
    today = date.today()
    open_rows = db.scalars(
        select(BudgetObligation).where(
            BudgetObligation.user_id == user.id,
            BudgetObligation.is_done.is_(False),
        )
    ).all()

    balances: Dict[str, float] = {}
    for row in open_rows:
        cur = (row.currency or "").upper()
        balances[cur] = balances.get(cur, 0.0) + float(row.amount or 0)
    balances = {cur: round(amount, 2) for cur, amount in balances.items()}

    upcoming_rows = sorted(
        (row for row in open_rows if row.due_date >= today),
        key=lambda row: (row.due_date, row.id),
    )[:UPCOMING_LIMIT]
    upcoming = [
        ObligationUpcomingItem(
            id=row.id,
            title=row.title,
            due_date=row.due_date,
            amount=float(row.amount or 0),
            currency=(row.currency or "").upper(),
        )
        for row in upcoming_rows
    ]

    return ObligationsBlock(
        open_count=len(open_rows),
        open_balances=balances,
        upcoming=upcoming,
    )


# ===== Routes =====

@router.get("/summary", response_model=DashboardSummaryOut)
def dashboard_summary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Сводка для главной страницы: инвестиции, бюджет текущего месяца, обязательства."""
    return DashboardSummaryOut(
        investments=_investments_block(db, user),
        budget=_budget_block(user, db),
        obligations=_obligations_block(db, user),
    )