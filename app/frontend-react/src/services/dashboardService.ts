import { apiClient } from '../lib/api';

// ===== Типы ответа GET /dashboard/summary =====

export interface InvestmentTopItem {
  figi: string;
  ticker: string | null;
  name: string | null;
  value: number;
  share_pct: number;
}

export interface InvestmentsBlock {
  portfolio_count: number;
  total_value: number;
  top_assets: InvestmentTopItem[];
}

export interface BudgetBlock {
  month: string; // YYYY-MM
  income_total: number;
  expense_total: number;
  net_total: number;
}

export interface ObligationUpcomingItem {
  id: number;
  title: string;
  due_date: string; // YYYY-MM-DD
  amount: number;
  currency: string;
}

export interface ObligationsBlock {
  open_count: number;
  open_balances: Record<string, number>;
  open_amount_total: number; // общая сумма открытых обязательных платежей
  upcoming: ObligationUpcomingItem[];
}

export interface LoanNextPaymentItem {
  title: string;
  due_date: string; // YYYY-MM-DD
  amount: number;
}

export interface RemainingPoint {
  month: number; // 1..12
  remaining: number; // остаток долга на конец месяца
}

export interface LoansBlock {
  active_count: number;
  remaining_total: number; // остаток долга по кредитам/ипотеке
  paid_total: number; // уже выплачено
  next_payment: LoanNextPaymentItem | null;
  remaining_by_month: RemainingPoint[]; // динамика остатка долга по месяцам года
}

export interface MonthPoint {
  month: number; // 1..12
  income: number;
  expense: number;
  net: number;
}

export interface YearBlock {
  year: number;
  income_total: number;
  expense_total: number;
  net_total: number;
  monthly_data: MonthPoint[];
}

export interface CategorySlice {
  name: string;
  amount: number;
}

export interface DashboardSummary {
  month: string; // YYYY-MM, за который посчитана сводка
  investments: InvestmentsBlock;
  budget: BudgetBlock;
  obligations: ObligationsBlock;
  loans: LoansBlock;
  year: YearBlock;
  expense_structure: CategorySlice[]; // расходы по категориям выбранного месяца
}

export const dashboardService = {
  async getSummary(month?: string): Promise<DashboardSummary> {
    const response = await apiClient.get<DashboardSummary>('/dashboard/summary', {
      params: month ? { month } : undefined,
    });
    return response.data;
  },
};