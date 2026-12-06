from __future__ import annotations

import calendar
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List

from fastapi import APIRouter, Depends, Query, HTTPException
from pydantic import BaseModel

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.backend.core.auth import get_current_user
from app.backend.db.session import get_db
from app.backend.models.user import User
from app.backend.models.portfolio import Portfolio, Position
from app.backend.models.instrument import Instrument
from app.backend.models.budget import BudgetObligation, ObligationBlock
from app.backend.core.constants import (
    DEFAULT_OBLIGATION_STATUS,
    DAYS_IN_YEAR,
    ROUNDING_PRECISION,
    PERCENT_DIVISOR,
)
from app.backend.api.budget_summary import month_summary, year_summary, charts as budget_charts
from app.backend.api.budget_obligation_blocks import (
    _calc_metrics_exact,
    resolve_next_payment_date,
    resolve_next_payment_amount,
)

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
    open_balances: Dict[str, float]  # сумма открытых платежей по каждой валюте
    open_amount_total: float  # общая сумма открытых обязательных платежей
    upcoming: List[ObligationUpcomingItem]  # ближайшие непросроченные платежи


class LoanNextPaymentItem(BaseModel):
    title: str
    due_date: date
    amount: float


class RemainingPoint(BaseModel):
    month: int
    remaining: float  # остаток долга по активным кредитам на конец месяца


class LoansBlock(BaseModel):
    # Кредиты и ипотека (obligation_blocks) — отдельно от обязательных платежей бюджета.
    active_count: int
    remaining_total: float  # остаток долга (тот же расчёт, что на странице /obligations)
    paid_total: float  # сколько уже выплачено
    next_payment: LoanNextPaymentItem | None = None  # ближайший платёж по кредитам
    remaining_by_month: List[RemainingPoint] = []  # динамика остатка долга по месяцам года


class MonthPoint(BaseModel):
    month: int
    income: float
    expense: float
    net: float


class YearBlock(BaseModel):
    year: int
    income_total: float
    expense_total: float
    net_total: float
    monthly_data: List[MonthPoint]


class CategorySlice(BaseModel):
    name: str
    amount: float


class DashboardSummaryOut(BaseModel):
    month: str  # YYYY-MM, за который посчитана сводка
    investments: InvestmentsBlock
    budget: BudgetBlock
    obligations: ObligationsBlock
    loans: LoansBlock
    year: YearBlock
    expense_structure: List[CategorySlice]  # расходы по категориям выбранного месяца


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


def _budget_block(user: User, db: Session, sel_year: int, sel_month: int) -> BudgetBlock:
    # Переиспользуем готовую сводку за выбранный календарный месяц
    summary = month_summary(
        date_from=date(sel_year, sel_month, 1).isoformat(),
        date_to=None,  # None = последний день месяца date_from (логика _dates)
        db=db,
        user=user,
    )
    return BudgetBlock(
        month=f"{sel_year:04d}-{sel_month:02d}",
        income_total=summary.income_total,
        expense_total=summary.expense_total,
        net_total=summary.net_total,
    )


def _year_block(db: Session, user: User, sel_year: int) -> YearBlock:
    # Переиспользуем годовую сводку бюджета (тот же источник, что «Годовой обзор»)
    yearly = year_summary(year=sel_year, db=db, user=user)
    return YearBlock(
        year=sel_year,
        income_total=yearly.income_total,
        expense_total=yearly.expense_total,
        net_total=yearly.net_total,
        monthly_data=[
            MonthPoint(
                month=row["month"],
                income=row["income"],
                expense=row["expense"],
                net=row["net"],
            )
            for row in yearly.monthly_data
        ],
    )


def _expense_structure_block(db: Session, user: User, sel_year: int, sel_month: int) -> List[CategorySlice]:
    # Категории расходов выбранного месяца (тот же источник, что кольцевые диаграммы бюджета)
    month_charts = budget_charts(
        date_from=date(sel_year, sel_month, 1).isoformat(),
        date_to=None,
        db=db,
        user=user,
    )
    slices = sorted(month_charts.expense_by_category, key=lambda s: s.amount, reverse=True)
    return [CategorySlice(name=s.name, amount=float(s.amount)) for s in slices[:10]]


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
        open_amount_total=round(sum(float(row.amount or 0) for row in open_rows), 2),
        upcoming=upcoming,
    )


def _remaining_at(block: ObligationBlock, cutoff: date) -> float:
    """Остаток долга кредита на конец дня `cutoff`.

    Тот же алгоритм, что в _calc_metrics_exact (проценты ACT/365F, платёж сначала
    гасит проценты, остаток — тело), но учитываются только платежи с датой <= cutoff.
    Начисленные, но не оплаченные проценты остаток не уменьшают — как и в точном расчёте.
    """
    total = float(block.total or 0)
    if total <= 0:
        return 0.0

    balance = Decimal(str(total)).quantize(ROUNDING_PRECISION, rounding=ROUND_HALF_UP)
    rate_year = Decimal(str(block.rate or 0)) / Decimal(str(PERCENT_DIVISOR))
    if rate_year < 0:
        return round(max(0.0, total), 2)

    pays = [
        p for p in (block.payments or [])
        if p.ok and p.date and p.date <= cutoff and float(p.amount or 0) > 0
    ]
    pays.sort(key=lambda x: (x.date, x.n))

    prev_date: date | None = block.start_date or (pays[0].date if pays else None)
    if prev_date is None:
        return round(float(balance), 2)

    for p in pays:
        days = max(0, (p.date - prev_date).days)
        interest = (
            balance * rate_year * Decimal(days) / Decimal(str(DAYS_IN_YEAR))
        ).quantize(ROUNDING_PRECISION, rounding=ROUND_HALF_UP)

        amt = Decimal(str(p.amount or 0)).quantize(ROUNDING_PRECISION, rounding=ROUND_HALF_UP)
        interest_part = amt if amt <= interest else interest
        principal_part = amt - interest_part
        if principal_part > balance:
            principal_part = balance

        balance = (balance - principal_part).quantize(ROUNDING_PRECISION, rounding=ROUND_HALF_UP)
        prev_date = p.date

    return round(float(balance), 2)


def _loans_block(db: Session, user: User, sel_year: int) -> LoansBlock:
    """Кредиты и ипотека: остаток долга считается тем же _calc_metrics_exact,
    что и на странице /obligations, чтобы цифры не расходились."""
    today = date.today()
    active_rows = db.scalars(
        select(ObligationBlock).where(
            ObligationBlock.user_id == user.id,
            ObligationBlock.status == DEFAULT_OBLIGATION_STATUS,
        )
    ).all()

    remaining_total = 0.0
    paid_total = 0.0
    next_payment: LoanNextPaymentItem | None = None

    for row in active_rows:
        metrics = _calc_metrics_exact(row)
        remaining_total += float(metrics.get("remaining") or 0)
        paid_total += float(metrics.get("paid_total") or 0)

        next_date = resolve_next_payment_date(row, anchor=today)
        if next_date and (next_payment is None or next_date < next_payment.due_date):
            next_payment = LoanNextPaymentItem(
                title=row.title,
                due_date=next_date,
                amount=resolve_next_payment_amount(row, next_date),
            )

    # Динамика остатка долга: на конец каждого месяца выбранного года
    remaining_by_month: List[RemainingPoint] = []
    for month in range(1, 13):
        last_day = calendar.monthrange(sel_year, month)[1]
        cutoff = date(sel_year, month, last_day)
        total_remaining = sum(_remaining_at(row, cutoff) for row in active_rows)
        remaining_by_month.append(RemainingPoint(month=month, remaining=round(total_remaining, 2)))

    return LoansBlock(
        active_count=len(active_rows),
        remaining_total=round(remaining_total, 2),
        paid_total=round(paid_total, 2),
        next_payment=next_payment,
        remaining_by_month=remaining_by_month,
    )


# ===== Routes =====

@router.get("/summary", response_model=DashboardSummaryOut)
def dashboard_summary(
    month: str | None = Query(None, description="Период YYYY-MM, по умолчанию текущий месяц"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Сводка для главной страницы: инвестиции, бюджет выбранного месяца,
    обязательства, кредиты + годовой график и структура расходов."""
    today = date.today()
    if month:
        try:
            sel_year, sel_month = (int(part) for part in month.split("-"))
        except ValueError:
            raise HTTPException(status_code=422, detail="month должен быть в формате YYYY-MM")
        if not (1 <= sel_month <= 12 and 2000 <= sel_year <= 2100):
            raise HTTPException(status_code=422, detail="month должен быть в формате YYYY-MM")
    else:
        sel_year, sel_month = today.year, today.month

    return DashboardSummaryOut(
        month=f"{sel_year:04d}-{sel_month:02d}",
        investments=_investments_block(db, user),
        budget=_budget_block(user, db, sel_year, sel_month),
        obligations=_obligations_block(db, user),
        loans=_loans_block(db, user, sel_year),
        year=_year_block(db, user, sel_year),
        expense_structure=_expense_structure_block(db, user, sel_year, sel_month),
    )