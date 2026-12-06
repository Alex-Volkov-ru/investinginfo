import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, Wallet, FileText, ChevronRight } from 'lucide-react';
import { dashboardService, DashboardSummary } from '../services/dashboardService';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';

const money = (value: number) =>
  value.toLocaleString('ru-RU', { maximumFractionDigits: 2 });

const monthTitle = (month: string) => {
  try {
    return format(parseISO(`${month}-01`), 'LLLL yyyy', { locale: ru });
  } catch {
    return month;
  }
};

const DashboardPage = () => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await dashboardService.getSummary();
        setSummary(data);
      } catch (error) {
        // Ошибка обработана в interceptor
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 animate-pulse h-40" />
        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 animate-pulse h-40" />
        <div className="bg-white dark:bg-gray-800 rounded-lg p-6 animate-pulse h-40" />
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 text-center text-gray-600 dark:text-gray-400">
        Не удалось загрузить дашборд
      </div>
    );
  }

  const { investments, budget, obligations } = summary;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">Главная</h1>

      {/* Блок: Инвестиции */}
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">Инвестиции</h2>
          </div>
          <Link
            to="/investments"
            className="flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline"
          >
            Перейти <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {investments.portfolio_count === 0 ? (
          <p className="text-gray-600 dark:text-gray-400">
            Портфелей пока нет. Создайте портфель на странице инвестиций.
          </p>
        ) : (
          <div>
            <p className="text-3xl font-semibold text-gray-900 dark:text-white mb-1">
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
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">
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
        <div className="grid grid-cols-3 gap-4">
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Доходы</p>
            <p className="text-xl font-semibold text-green-600 dark:text-green-400">
              +{money(budget.income_total)} ₽
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Расходы</p>
            <p className="text-xl font-semibold text-red-600 dark:text-red-400">
              −{money(budget.expense_total)} ₽
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Сальдо</p>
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

      {/* Блок: Обязательства */}
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">Обязательства</h2>
          </div>
          <Link
            to="/obligations"
            className="flex items-center gap-1 text-sm text-primary-600 dark:text-primary-400 hover:underline"
          >
            Перейти <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {obligations.open_count === 0 ? (
          <p className="text-gray-600 dark:text-gray-400">
            Открытых обязательств нет. Всё выплачено 🎉
          </p>
        ) : (
          <div>
            <div className="flex flex-wrap gap-4 mb-4">
              {Object.entries(obligations.open_balances).map(([currency, amount]) => (
                <div key={currency}>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Остаток долга, {currency}
                  </p>
                  <p className="text-xl font-semibold text-gray-900 dark:text-white">
                    {money(amount)} ₽
                  </p>
                </div>
              ))}
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Открытых</p>
                <p className="text-xl font-semibold text-gray-900 dark:text-white">
                  {obligations.open_count}
                </p>
              </div>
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