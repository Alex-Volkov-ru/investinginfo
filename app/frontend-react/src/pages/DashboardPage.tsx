import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, Wallet, FileText, Landmark, ChevronRight, BarChart3 } from '../components/LocalIcons';
import { Line, Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  ChartOptions,
  ChartData,
} from 'chart.js';
import { dashboardService, DashboardSummary } from '../services/dashboardService';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { MonthYearPicker } from '../components/MonthYearPicker';
import { useTheme } from '../contexts/ThemeContext';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend
);

const MONTH_NAMES = [
  'Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн',
  'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек',
];

const DOUGHNUT_COLORS = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#14B8A6', '#F97316', '#6366F1', '#84CC16',
];

const money = (value: number) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });

const moneyShort = (value: number) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: 0 });

const monthTitle = (month: string) => {
  try {
    return format(parseISO(`${month}-01`), 'LLLL yyyy', { locale: ru });
  } catch {
    return month;
  }
};

const DashboardPage = () => {
  const { theme } = useTheme();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState<string | null>(null); // null = текущий месяц

  useEffect(() => {
    const load = async () => {
      try {
        const data = await dashboardService.getSummary(month ?? undefined);
        setSummary(data);
      } catch (error) {
        // Ошибка обработана в interceptor
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [month]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="card animate-pulse h-40" />
        <div className="card animate-pulse h-40" />
        <div className="card animate-pulse h-40" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="card empty-state py-12 text-center" role="status">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white">Обзор пока недоступен</h1>
        <p className="page-description mt-2">Не удалось загрузить данные. Попробуйте обновить страницу.</p>
      </div>
    );
  }

  const { investments, budget, obligations, loans, year, expense_structure } = summary;

  const getLabelColor = () => (theme === 'dark' ? '#d1d5db' : '#374151');
  const getGridColor = () => (theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)');

  // График 1: доходы / расходы / сальдо по месяцам выбранного года
  const yearTrendData: ChartData<'line'> = {
    labels: year.monthly_data.map((m) => MONTH_NAMES[m.month - 1]),
    datasets: [
      {
        label: 'Доходы',
        data: year.monthly_data.map((m) => m.income),
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        tension: 0.4,
        fill: true,
      },
      {
        label: 'Расходы',
        data: year.monthly_data.map((m) => m.expense),
        borderColor: '#EF4444',
        backgroundColor: 'rgba(239, 68, 68, 0.1)',
        tension: 0.4,
        fill: true,
      },
      {
        label: 'Сальдо',
        data: year.monthly_data.map((m) => m.net),
        borderColor: '#3B82F6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: false,
      },
    ],
  };

  // График 2: структура расходов выбранного месяца
  const expenseStructureData: ChartData<'doughnut'> = {
    labels: expense_structure.map((s) => s.name),
    datasets: [
      {
        data: expense_structure.map((s) => s.amount),
        backgroundColor: DOUGHNUT_COLORS,
        borderWidth: 0,
      },
    ],
  };

  // График 3: динамика остатка долга по месяцам года
  const debtTrendData: ChartData<'line'> = {
    labels: loans.remaining_by_month.map((p) => MONTH_NAMES[p.month - 1]),
    datasets: [
      {
        label: 'Остаток долга',
        data: loans.remaining_by_month.map((p) => p.remaining),
        borderColor: '#8B5CF6',
        backgroundColor: 'rgba(139, 92, 246, 0.1)',
        tension: 0.4,
        fill: true,
      },
    ],
  };

  const lineOptions = (currencyAxis: boolean): ChartOptions<'line'> => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { position: 'top' as const, labels: { color: getLabelColor() } },
      tooltip: {
        callbacks: {
          label: (context: any) =>
            context.parsed.y === null || context.parsed.y === undefined
              ? ''
              : `${context.dataset.label}: ${moneyShort(context.parsed.y)} ₽`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: currencyAxis,
        ticks: {
          color: getLabelColor(),
          callback: (value: number | string) =>
            typeof value === 'number' ? moneyShort(value) : String(value),
        },
        grid: { color: getGridColor() },
      },
      x: {
        ticks: { color: getLabelColor() },
        grid: { display: false },
      },
    },
  });

  const doughnutOptions: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom' as const, labels: { color: getLabelColor(), usePointStyle: true, padding: 16 } },
      tooltip: {
        callbacks: {
          label: (context: any) =>
            `${context.label}: ${moneyShort(context.parsed)} ₽`,
        },
      },
    },
  };

  const hasBudgetData =
    year.monthly_data.some((m) => m.income !== 0 || m.expense !== 0) ||
    expense_structure.length > 0;
  const hasLoans = loans.active_count > 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6">
      <header className="page-header xl:col-span-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="page-eyebrow">Личные финансы</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-900 dark:text-white">Главная</h1>
          <p className="page-description mt-2">Вся финансовая картина. Один спокойный взгляд.</p>
        </div>
        <div className="text-sm text-gray-500 dark:text-gray-400">
          <label htmlFor="dashboard-month" className="block mb-2">Обзор за месяц</label>
          <MonthYearPicker id="dashboard-month" label="Обзор за месяц" value={month ?? ''} onChange={(value) => setMonth(value || null)} />
        </div>
      </header>

      {/* Блок: Инвестиции */}
      <div className="card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="section-heading text-lg font-semibold text-gray-900 dark:text-white">Инвестиции</h2>
          </div>
          <Link
            to="/investments"
            className="flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline"
          >
            Перейти <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {investments.portfolio_count === 0 ? (
          <p className="empty-state rounded-2xl bg-gray-50 dark:bg-white/5 p-5 text-sm text-gray-500 dark:text-gray-400">
            Портфелей пока нет. Создайте портфель на странице инвестиций.
          </p>
        ) : (
          <div>
            <p className="stat-value mt-2 text-3xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white mb-1">
              {money(investments.total_value)} ₽
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              Стоимость позиций по средней цене покупки · портфелей: {investments.portfolio_count}
            </p>
            {investments.top_assets.length > 0 && (
              <ul className="space-y-2">
                {investments.top_assets.map((asset) => (
                  <li
                    key={asset.figi}
                    className="flex items-center justify-between text-sm text-gray-700 dark:text-gray-300"
                  >
                    <span className="font-medium">
                      {asset.ticker || asset.name || asset.figi}
                    </span>
                    <span>
                      {money(asset.value)} ₽ · {asset.share_pct}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Блок: Бюджет */}
      <div className="card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="section-heading text-lg font-semibold text-gray-900 dark:text-white">
              Бюджет · {monthTitle(budget.month)}
            </h2>
          </div>
          <Link
            to="/budget"
            className="flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline"
          >
            Перейти <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="stat-card min-w-0 rounded-2xl bg-gray-50 dark:bg-white/5 p-4">
            <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Доходы</p>
            <p className="text-xl font-semibold text-green-600 dark:text-green-400">
              +{money(budget.income_total)} ₽
            </p>
          </div>
          <div className="stat-card min-w-0 rounded-2xl bg-gray-50 dark:bg-white/5 p-4">
            <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Расходы</p>
            <p className="text-xl font-semibold text-red-600 dark:text-red-400">
              −{money(budget.expense_total)} ₽
            </p>
          </div>
          <div className="stat-card min-w-0 rounded-2xl bg-gray-50 dark:bg-white/5 p-4">
            <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Сальдо</p>
            <p
              className={`text-xl font-semibold ${
                budget.net_total >= 0
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {money(budget.net_total)} ₽
            </p>
          </div>
        </div>
      </div>

      {/* Блок: Графики */}
      <div className="card p-5 sm:p-6 xl:col-span-2">
        <div className="flex items-center gap-2 mb-4">
          <BarChart3 className="w-5 h-5 text-primary-600 dark:text-primary-400" />
          <h2 className="section-heading text-lg font-semibold text-gray-900 dark:text-white">
            Графики · {year.year} год
          </h2>
        </div>

        {/* Динамика доходов, расходов и сальдо по месяцам */}
        <div className="mb-8">
          <h3 className="section-heading text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Доходы, расходы и сальдо по месяцам
          </h3>
          <div className="h-64">
            <Line role="img" aria-label="Доходы, расходы и сальдо по месяцам года" data={yearTrendData} options={lineOptions(true)} />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Структура расходов выбранного месяца */}
          <div>
            <h3 className="section-heading text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
              Структура расходов · {monthTitle(budget.month)}
            </h3>
            {expense_structure.length === 0 ? (
              <p className="stat-label text-sm text-gray-500 dark:text-gray-400">
                Расходов за этот месяц нет.
              </p>
            ) : (
              <div className="h-64">
                <Doughnut role="img" aria-label="Структура расходов выбранного месяца" data={expenseStructureData} options={doughnutOptions} />
              </div>
            )}
          </div>

          {/* Динамика остатка долга */}
          <div>
            <h3 className="section-heading text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
              Остаток долга по кредитам · {year.year}
            </h3>
            {!hasLoans ? (
              <p className="stat-label text-sm text-gray-500 dark:text-gray-400">
                Активных кредитов и ипотеки нет.
              </p>
            ) : (
              <div className="h-64">
                <Line role="img" aria-label="Остаток долга по месяцам года" data={debtTrendData} options={lineOptions(false)} />
              </div>
            )}
          </div>
        </div>

        {!hasBudgetData && !hasLoans && (
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-4">
            За выбранный период пока нет данных для графиков.
          </p>
        )}
      </div>

      {/* Блок: Кредиты и ипотека */}
      <div className="card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="section-heading text-lg font-semibold text-gray-900 dark:text-white">
              Кредиты и ипотека
            </h2>
          </div>
          <Link
            to="/obligations"
            className="flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline"
          >
            Перейти <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {loans.active_count === 0 ? (
          <p className="empty-state rounded-2xl bg-gray-50 dark:bg-white/5 p-5 text-sm text-gray-500 dark:text-gray-400">
            Активных кредитов и ипотеки нет.
          </p>
        ) : (
          <div>
            <div className="flex flex-wrap gap-6 mb-4">
              <div>
                <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Остаток долга</p>
                <p className="stat-value mt-2 text-3xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white">
                  {money(loans.remaining_total)} ₽
                </p>
              </div>
              <div>
                <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Уже выплачено</p>
                <p className="text-xl font-semibold text-green-600 dark:text-green-400">
                  {money(loans.paid_total)} ₽
                </p>
              </div>
              <div>
                <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Активных кредитов</p>
                <p className="stat-value text-2xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white">
                  {loans.active_count}
                </p>
              </div>
            </div>
            {loans.next_payment && (
              <div className="text-sm text-gray-700 dark:text-gray-300">
                Ближайший платёж:{' '}
                <span className="font-medium">{loans.next_payment.title}</span> ·{' '}
                {format(parseISO(loans.next_payment.due_date), 'd MMM yyyy', { locale: ru })}{' '}
                · {money(loans.next_payment.amount)} ₽
              </div>
            )}
          </div>
        )}
      </div>

      {/* Блок: Обязательные платежи (бюджет) */}
      <div className="card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="section-heading text-lg font-semibold text-gray-900 dark:text-white">
              Обязательные платежи
            </h2>
          </div>
          <Link
            to="/budget"
            className="flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline"
          >
            Перейти <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {obligations.open_count === 0 ? (
          <p className="empty-state rounded-2xl bg-gray-50 dark:bg-white/5 p-5 text-sm text-gray-500 dark:text-gray-400">
            Открытых обязательных платежей нет.
          </p>
        ) : (
          <div>
            <div className="flex flex-wrap gap-6 mb-4">
              <div>
                <p className="stat-label text-sm text-gray-500 dark:text-gray-400">Открытых платежей</p>
                <p className="stat-value text-2xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white">
                  {obligations.open_count}
                </p>
              </div>
              {Object.entries(obligations.open_balances).map(([currency, amount]) => (
                <div key={currency}>
                  <p className="stat-label text-sm text-gray-500 dark:text-gray-400">
                    Не оплачено, {currency}
                  </p>
                  <p className="stat-value text-2xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white">
                    {money(amount)} ₽
                  </p>
                </div>
              ))}
            </div>
            {obligations.upcoming.length > 0 && (
              <div>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Ближайшие платежи
                </p>
                <ul className="space-y-2">
                  {obligations.upcoming.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between text-sm text-gray-700 dark:text-gray-300"
                    >
                      <span>
                        {item.title} ·{' '}
                        {format(parseISO(item.due_date), 'd MMM yyyy', { locale: ru })}
                      </span>
                      <span className="font-medium">
                        {money(item.amount)} {item.currency}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;