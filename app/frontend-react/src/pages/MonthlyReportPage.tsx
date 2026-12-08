import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Wallet, TrendingUp, CreditCard } from '../components/LocalIcons';
import { useAuth } from '../contexts/AuthContext';
import { monthlyReviewService, MonthlyReview } from '../services/monthlyReviewService';

const money = (value: number) => `${value.toLocaleString('ru-RU')} ₽`;

export default function MonthlyReportPage() {
  const { user, isInitializing } = useAuth();
  const location = useLocation();
  const isMobileRoute = location.pathname === '/monthly_report_mobile';
  const [review, setReview] = useState<MonthlyReview | null>(null);
  const [period, setPeriod] = useState<{ year?: number; month?: number }>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!user || isInitializing) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    monthlyReviewService.getReview(period.year, period.month).then((data) => {
      if (!cancelled) setReview(data);
    }).catch(() => {
      if (!cancelled) setFailed(true);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [user, isInitializing, period.year, period.month, retry]);

  if (isInitializing) {
    return <div role="status" className="empty-state min-h-[40vh]">Загрузка сводки…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;

  const today = new Date();
  const isCurrentMonth = review !== null && (review.year > today.getFullYear() || (review.year === today.getFullYear() && review.month >= today.getMonth() + 1));
  const changeMonth = (offset: number) => {
    if (!review || loading) return;
    const date = new Date(review.year, review.month - 1 + offset, 1);
    setPeriod({ year: date.getFullYear(), month: date.getMonth() + 1 });
  };
  const budgetHref = isMobileRoute ? '/budget_mobile' : '/budget';
  const investmentsHref = isMobileRoute ? '/mobile' : '/investments';
  const obligationsHref = isMobileRoute ? '/obligations_mobile' : '/obligations';

  return (
    <div className={isMobileRoute ? 'px-4 pt-5 pb-8 space-y-5' : 'max-w-6xl mx-auto py-2 space-y-6'} data-tour="monthly-report">
      <header className="page-header flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="page-eyebrow">Ваша финансовая картина</p>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Сводка месяца</h1>
          <p className="page-description">Бюджет, инвестиции и обязательства. Главное — в одном месте.</p>
        </div>
        <div className="surface-inset flex w-full sm:w-auto items-center justify-between gap-2 rounded-[20px] p-1.5" aria-label="Выбор месяца">
          <button type="button" className="btn btn-secondary min-h-[44px] min-w-[44px] !p-2" aria-label="Предыдущий месяц" onClick={() => changeMonth(-1)} disabled={!review || loading}><ChevronLeft className="h-4 w-4" /></button>
          <p className="px-2 text-sm font-medium capitalize text-gray-900 dark:text-gray-100" aria-live="polite">
            {review ? new Date(review.year, review.month - 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }) : 'Обзор'}
          </p>
          <button type="button" className="btn btn-secondary min-h-[44px] min-w-[44px] !p-2" aria-label="Следующий месяц" onClick={() => changeMonth(1)} disabled={!review || loading || isCurrentMonth}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </header>

      {loading ? (
        <div className="card empty-state" role="status"><CalendarDays className="mx-auto mb-3 h-8 w-8 text-blue-500" /><p>Собираем итоги месяца…</p></div>
      ) : failed || !review ? (
        <div className="card empty-state" role="alert">
          <h2 className="section-heading">Не удалось загрузить сводку</h2>
          <p className="page-description mb-4">Данные не потеряны. Попробуйте загрузить их ещё раз.</p>
          <button type="button" className="btn btn-primary" onClick={() => setRetry((value) => value + 1)}>Повторить</button>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4" aria-label="Итоги бюджета">
            {[
              { label: 'Доходы', value: review.budget.total_income, note: 'За выбранный месяц' },
              { label: 'Расходы', value: review.budget.total_expense, note: 'За выбранный месяц' },
              { label: 'Результат бюджета', value: review.budget.net_result, note: 'Доходы минус расходы' },
            ].map((stat) => (
              <div key={stat.label} className="stat-card min-w-0">
                <p className="stat-label">{stat.label}</p>
                <p className={`stat-value tabular-nums break-words ${stat.label === 'Результат бюджета' ? stat.value < 0 ? '!text-red-600 dark:!text-red-400' : '!text-blue-600 dark:!text-blue-400' : ''}`}>{money(stat.value)}</p>
                <p className="stat-note">{stat.note}</p>
              </div>
            ))}
          </section>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            <section className="card min-w-0 space-y-5">
              <div className="flex items-center gap-3"><span className="rounded-2xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"><Wallet className="h-5 w-5" /></span><h2 className="section-heading !mb-0">Бюджет</h2></div>
              {review.budget.categories_over_limit > 0 ? (
                <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  <p className="font-medium">Превышен лимит: {review.budget.categories_over_limit} категорий</p>
                  <ul className="mt-3 space-y-2">{review.budget.top_over_limit.map((category) => <li key={category.category_id} className="flex flex-wrap justify-between gap-2"><span>{category.category_name}</span><span className="tabular-nums">+{money(category.spent - category.monthly_limit)}</span></li>)}</ul>
                </div>
              ) : (
                <div className="surface-inset rounded-2xl p-4 text-sm text-gray-600 dark:text-gray-400">
                  {review.budget.categories_with_limits > 0 ? 'Все категории в рамках установленных лимитов.' : 'Лимиты категорий не заданы. Их можно настроить в бюджете.'}
                </div>
              )}
              <Link to={budgetHref} className="btn btn-secondary w-full gap-2">Открыть бюджет <ArrowRight className="h-4 w-4" /></Link>
            </section>
            <section className="card min-w-0 space-y-5">
              <div className="flex items-center gap-3"><span className="rounded-2xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"><TrendingUp className="h-5 w-5" /></span><h2 className="section-heading !mb-0">Инвестиции</h2></div>
              {review.investments.has_portfolio ? (
                <dl className="surface-inset rounded-2xl p-4 space-y-3 text-sm"><div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">Портфели</dt><dd className="font-semibold tabular-nums">{review.investments.portfolios_count}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">Позиции</dt><dd className="font-semibold tabular-nums">{review.investments.positions_count}</dd></div></dl>
              ) : (
                <div className="surface-inset rounded-2xl p-4 text-sm text-gray-600 dark:text-gray-400"><p className="font-medium text-gray-900 dark:text-gray-100 mb-1">Портфель пока не создан</p><p>Добавьте портфель, чтобы видеть состав ваших инвестиций.</p></div>
              )}
              <Link to={investmentsHref} className="btn btn-secondary w-full gap-2">{review.investments.has_portfolio ? 'Открыть портфель' : 'Добавить портфель'} <ArrowRight className="h-4 w-4" /></Link>
            </section>
            <section className="card min-w-0 space-y-5">
              <div className="flex items-center gap-3"><span className="rounded-2xl bg-blue-50 p-3 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"><CreditCard className="h-5 w-5" /></span><h2 className="section-heading !mb-0">Обязательства</h2></div>
              {review.obligations.blocks.length > 0 ? (
                <div className="space-y-3">{review.obligations.blocks.map((block) => (
                  <div key={block.block_id} className="surface-inset rounded-2xl p-4 text-sm space-y-2">
                    <h3 className="font-semibold break-words">{block.title}</h3>
                    <p className="text-gray-500 dark:text-gray-400">{block.payments_in_month_count > 0 ? `Оплачено: ${block.payments_in_month_count} платеж(ей), ${money(block.payments_in_month_amount)}` : 'В этом месяце платежей не было'}</p>
                    <p>Остаток: <span className="font-medium tabular-nums">{money(block.remaining)}</span></p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Погашено {block.progress_pct.toFixed(1)}%</p>
                  </div>
                ))}</div>
              ) : <p className="surface-inset rounded-2xl p-4 text-sm text-gray-500 dark:text-gray-400">Нет активных кредитов или платежей за этот месяц.</p>}
              {review.obligations.upcoming_payments_count > 0 && <div className="rounded-2xl bg-blue-50 p-4 text-sm dark:bg-blue-950/40"><p className="text-gray-600 dark:text-gray-400">Ближайшие 7 дней · {review.obligations.upcoming_payments_count} платеж(ей)</p><p className="mt-1 text-lg font-semibold tabular-nums text-blue-600 dark:text-blue-400">{money(review.obligations.upcoming_payments_amount)}</p></div>}
              <Link to={obligationsHref} className="btn btn-secondary w-full gap-2">Открыть обязательства <ArrowRight className="h-4 w-4" /></Link>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
