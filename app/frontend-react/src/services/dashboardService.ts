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
  upcoming: ObligationUpcomingItem[];
}

export interface DashboardSummary {
  investments: InvestmentsBlock;
  budget: BudgetBlock;
  obligations: ObligationsBlock;
}

export const dashboardService = {
  async getSummary(): Promise<DashboardSummary> {
    const response = await apiClient.get<DashboardSummary>('/dashboard/summary');
    return response.data;
  },
};