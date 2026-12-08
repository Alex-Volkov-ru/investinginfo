import { useState, useEffect } from 'react';
import { Check } from '../components/LocalIcons';
import { BootstrapIcon } from '../components/BootstrapIcon';
import { budgetService } from '../services/budgetService';
import {
  BudgetAccount,
  BudgetCategory,
  BudgetTransaction,
  MonthSummary,
  Charts,
  BudgetObligation,
  YearSummary,
} from '../types';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { IncomeExpenseCharts } from '../components/Charts';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { MonthYearPicker } from '../components/MonthYearPicker';
import { DatePicker } from '../components/DatePicker';
import { YearPicker } from '../components/YearPicker';
import { YearDashboard } from '../components/YearDashboard';

const BudgetPageMobile = () => {
  const [accounts, setAccounts] = useState<BudgetAccount[]>([]);
  const [categories, setCategories] = useState<BudgetCategory[]>([]);
  const [transactions, setTransactions] = useState<BudgetTransaction[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [charts, setCharts] = useState<Charts | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'summary' | 'transactions' | 'accounts' | 'categories' | 'obligations' | 'year'>('summary');
  const [obligations, setObligations] = useState<BudgetObligation[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [yearSummary, setYearSummary] = useState<YearSummary | null>(null);
  const [yearLoading, setYearLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const [newAccount, setNewAccount] = useState({ title: '', currency: 'RUB', is_savings: false });
  const [newCategory, setNewCategory] = useState({ kind: 'expense' as 'income' | 'expense', name: '', monthly_limit: null as number | null });
  const [editingCategory, setEditingCategory] = useState<BudgetCategory | null>(null);
  const [newTransaction, setNewTransaction] = useState({
    type: 'expense' as 'income' | 'expense' | 'transfer',
    account_id: 0,
    contra_account_id: 0,
    category_id: 0,
    amount: 0,
    currency: 'RUB',
    occurred_at: format(new Date(), 'yyyy-MM-dd'),
    description: '',
  });
  const [newObligation, setNewObligation] = useState({
    title: '',
    due_date: format(new Date(), 'yyyy-MM-dd'),
    amount: 0,
    currency: 'RUB',
  });
  const [currentPage, setCurrentPage] = useState(1);
  const transactionsPerPage = 10;

  // Сбрасываем страницу при изменении месяца
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedMonth]);

  useEffect(() => {
    if (activeTab === 'year') {
      loadYearData();
    } else {
      loadData();
    }
  }, [selectedMonth, selectedYear, activeTab]);

  const loadYearData = async () => {
    setYearLoading(true);
    try {
      const data = await budgetService.getYearSummary(selectedYear);
      setYearSummary(data);
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setYearLoading(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [year, month] = selectedMonth.split('-');
      const dateFrom = `${year}-${month}-01`;
      const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
      const dateTo = `${year}-${month}-${lastDay}`;

      const [accountsData, categoriesData, transactionsData, summaryData, chartsData, obligationsData] = await Promise.all([
        budgetService.getAccounts(),
        budgetService.getCategories(),
        budgetService.getTransactions({ date_from: dateFrom, date_to: dateTo }),
        budgetService.getMonthSummary(dateFrom, dateTo),
        budgetService.getCharts(dateFrom, dateTo),
        budgetService.getObligations(selectedMonth),
      ]);

      setAccounts(accountsData);
      setCategories(categoriesData);
      setTransactions(transactionsData);
      setSummary(summaryData);
      setCharts(chartsData);
      setObligations(obligationsData);
      if (accountsData.length > 0 && !newTransaction.account_id) {
        setNewTransaction({ ...newTransaction, account_id: accountsData[0].id });
      }
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTransaction = (transactionId: number) => {
    const transaction = transactions.find((t) => t.id === transactionId);
    setConfirmDialog({
      isOpen: true,
      title: 'Удаление транзакции',
      message: `Вы уверены, что хотите удалить транзакцию на сумму ${transaction?.amount.toLocaleString('ru-RU', { style: 'currency', currency: transaction?.currency || 'RUB' })}?`,
      onConfirm: async () => {
        try {
          await budgetService.deleteTransaction(transactionId);
          setTransactions(transactions.filter((t) => t.id !== transactionId));
          await loadData();
          toast.success('Транзакция удалена');
        } catch (error) {
          // Ошибка обработана в interceptor
        } finally {
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleCreateTransaction = async () => {
    if (!newTransaction.account_id || !newTransaction.amount) {
      toast.error('Заполните обязательные поля');
      return;
    }
    if (newTransaction.type === 'transfer') {
      if (!newTransaction.contra_account_id) {
        toast.error('Выберите счёт получателя');
        return;
      }
      if (newTransaction.contra_account_id === newTransaction.account_id) {
        toast.error('Счёт отправителя и получателя должны различаться');
        return;
      }
    }

    try {
      await budgetService.createTransaction(newTransaction);
      setNewTransaction({
        type: 'expense',
        account_id: accounts[0]?.id || 0,
        contra_account_id: 0,
        category_id: 0,
        amount: 0,
        currency: 'RUB',
        occurred_at: format(new Date(), 'yyyy-MM-dd'),
        description: '',
      });
      setShowAddModal(false);
      await loadData();
      toast.success('Транзакция создана');
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleCreateAccount = async () => {
    if (!newAccount.title.trim()) {
      toast.error('Введите название счета');
      return;
    }

    try {
      const account = await budgetService.createAccount(newAccount);
      setAccounts([...accounts, account]);
      setNewAccount({ title: '', currency: 'RUB', is_savings: false });
      setShowAccountModal(false);
      toast.success('Счет создан');
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleDeleteAccount = (accountId: number) => {
    const account = accounts.find((a) => a.id === accountId);
    setConfirmDialog({
      isOpen: true,
      title: 'Удаление счета',
      message: `Вы уверены, что хотите удалить счет "${account?.title}"?`,
      onConfirm: async () => {
        try {
          await budgetService.deleteAccount(accountId);
          setAccounts(accounts.filter((a) => a.id !== accountId));
          toast.success('Счет удален');
          await loadData();
        } catch (error) {
          // Ошибка обработана в interceptor
        } finally {
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleCreateCategory = async () => {
    if (!newCategory.name.trim()) {
      toast.error('Введите название категории');
      return;
    }

    try {
      const category = await budgetService.createCategory(newCategory);
      setCategories([...categories, category]);
      setNewCategory({ kind: 'expense', name: '', monthly_limit: null });
      setShowCategoryModal(false);
      toast.success('Категория создана');
      await loadData();
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleUpdateCategory = async () => {
    if (!editingCategory) return;
    if (!editingCategory.name.trim()) {
      toast.error('Введите название категории');
      return;
    }

    try {
      const updated = await budgetService.updateCategory(editingCategory.id, {
        name: editingCategory.name,
        monthly_limit: editingCategory.monthly_limit,
      });
      setCategories(categories.map(cat => cat.id === updated.id ? updated : cat));
      setEditingCategory(null);
      toast.success('Категория обновлена');
      await loadData();
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleDeleteCategory = (categoryId: number) => {
    const category = categories.find((c) => c.id === categoryId);
    setConfirmDialog({
      isOpen: true,
      title: 'Удаление категории',
      message: `Вы уверены, что хотите удалить категорию "${category?.name}"?`,
      onConfirm: async () => {
        try {
          await budgetService.deleteCategory(categoryId);
          setCategories(categories.filter((c) => c.id !== categoryId));
          toast.success('Категория удалена');
          await loadData();
        } catch (error) {
          // Ошибка обработана в interceptor
        } finally {
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleCreateObligation = async () => {
    if (!newObligation.title.trim() || !newObligation.amount) {
      toast.error('Заполните название и сумму');
      return;
    }

    try {
      const obligation = await budgetService.createObligation(newObligation);
      setObligations([...obligations, obligation]);
      setNewObligation({
        title: '',
        due_date: format(new Date(), 'yyyy-MM-dd'),
        amount: 0,
        currency: 'RUB',
      });
      toast.success('Обязательный платеж добавлен');
      await loadData();
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleUpdateObligation = async (obligationId: number, isDone: boolean) => {
    try {
      const updated = await budgetService.updateObligation(obligationId, { is_done: isDone });
      setObligations(obligations.map((o) => (o.id === updated.id ? updated : o)));
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleDeleteObligation = (obligationId: number) => {
    const obligation = obligations.find((o) => o.id === obligationId);
    setConfirmDialog({
      isOpen: true,
      title: 'Удаление платежа',
      message: `Вы уверены, что хотите удалить "${obligation?.title}"?`,
      onConfirm: async () => {
        try {
          await budgetService.deleteObligation(obligationId);
          setObligations(obligations.filter((o) => o.id !== obligationId));
          toast.success('Платеж удален');
        } catch (error) {
          // Ошибка обработана в interceptor
        } finally {
          setConfirmDialog(null);
        }
      },
    });
  };

  const incomeCategories = categories.filter((c) => c.kind === 'income' && c.is_active);
  const expenseCategories = categories.filter((c) => c.kind === 'expense' && c.is_active);

  // Вычисляем суммы расходов по категориям за месяц
  const categoryExpenses = transactions
    .filter(tx => tx.type === 'expense' && tx.category_id)
    .reduce((acc, tx) => {
      const catId = tx.category_id!;
      acc[catId] = (acc[catId] || 0) + tx.amount;
      return acc;
    }, {} as Record<number, number>);

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header */}
      <header className="page-header flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="page-eyebrow">Личные финансы</p>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Бюджет</h1>
          <p className="page-description mt-2">Доходы, расходы и планы.</p>
        </div>
        <button
          aria-label="Добавить транзакцию"
          data-tour="budget-toolbar"
          onClick={() => setShowAddModal(true)}
          className="btn btn-primary min-w-[44px] min-h-[44px] flex items-center justify-center"
        >
          <BootstrapIcon name="plus-lg" size={20} />
        </button>
      </header>

      {/* Month Selector */}
      <div className="card flex flex-col items-stretch gap-2" data-tour="budget-period">
        <label htmlFor="budget-mobile-month" className="text-sm font-medium text-gray-500 dark:text-gray-400">Период</label>
        <MonthYearPicker id="budget-mobile-month" label="Период бюджета" value={selectedMonth} onChange={setSelectedMonth} />
      </div>

      {/* Tabs */}
      <nav className="segmented-control flex max-w-full gap-1 overflow-x-auto" aria-label="Разделы бюджета" data-tour="budget-tabs">
        {[
          { id: 'summary', label: 'Сводка' },
          { id: 'transactions', label: 'Транзакции' },
          { id: 'obligations', label: 'Платежи' },
          { id: 'year', label: 'Год' },
          { id: 'accounts', label: 'Счета' },
          { id: 'categories', label: 'Категории' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            aria-pressed={activeTab === tab.id}
            className="segmented-item shrink-0 whitespace-nowrap min-h-[44px] px-4"
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Summary Tab */}
      <div data-tour="budget-content">
      {activeTab === 'summary' && (
        <div className="space-y-4">
          {loading ? (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : summary ? (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="card stat-card min-w-0 p-4">
                  <div className="stat-label text-xs text-gray-600 dark:text-gray-400 mb-2">Доходы</div>
                  <div className="stat-value text-xl font-semibold tracking-tight tabular-nums break-words text-green-600 dark:text-green-400">
                    {summary.income_total.toLocaleString('ru-RU', {
                      style: 'currency',
                      currency: 'RUB',
                      maximumFractionDigits: 0,
                    })}
                  </div>
                </div>
                <div className="card stat-card min-w-0 p-4">
                  <div className="stat-label text-xs text-gray-600 dark:text-gray-400 mb-2">Расходы</div>
                  <div className="stat-value text-xl font-semibold tracking-tight tabular-nums break-words text-red-600 dark:text-red-400">
                    {summary.expense_total.toLocaleString('ru-RU', {
                      style: 'currency',
                      currency: 'RUB',
                      maximumFractionDigits: 0,
                    })}
                  </div>
                </div>
                <div className="card stat-card min-w-0 p-4">
                  <div className="stat-label text-xs text-gray-600 dark:text-gray-400 mb-2">Баланс</div>
                  <div className={`stat-value text-xl font-semibold tracking-tight tabular-nums break-words ${summary.net_total >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                    {summary.net_total.toLocaleString('ru-RU', {
                      style: 'currency',
                      currency: 'RUB',
                      maximumFractionDigits: 0,
                    })}
                  </div>
                </div>
                <div className="card stat-card min-w-0 p-4">
                  <div className="stat-label text-xs text-gray-600 dark:text-gray-400 mb-2">Сбережения</div>
                  <div className="stat-value text-xl font-semibold tracking-tight tabular-nums break-words text-blue-600 dark:text-blue-400 mb-3">
                    {summary.savings.toLocaleString('ru-RU', {
                      style: 'currency',
                      currency: 'RUB',
                      maximumFractionDigits: 0,
                    })}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const savingsAccount = accounts.find((a) => a.is_savings);
                        setNewTransaction((prev) => ({
                          ...prev,
                          type: 'transfer',
                          account_id: savingsAccount?.id ?? 0,
                          contra_account_id: accounts.find((a) => !a.is_savings)?.id ?? 0,
                          category_id: 0,
                        }));
                        setActiveTab('transactions');
                        setShowAddModal(true);
                      }}
                      className="btn btn-primary flex-1 min-h-[44px] px-2 text-xs"
                    >
                      Снять
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const savingsAccount = accounts.find((a) => a.is_savings);
                        setNewTransaction((prev) => ({
                          ...prev,
                          type: 'transfer',
                          contra_account_id: savingsAccount?.id ?? 0,
                          category_id: 0,
                        }));
                        setActiveTab('transactions');
                        setShowAddModal(true);
                      }}
                      className="btn btn-secondary flex-1 min-h-[44px] px-2 text-xs"
                    >
                      Пополнить
                    </button>
                  </div>
                </div>
              </div>

              {/* Charts */}
              {charts && (
                <div className="card p-4">
                  <IncomeExpenseCharts 
                    incomeData={charts.income_by_category}
                    expenseData={charts.expense_by_category}
                  />
                </div>
              )}
            </>
          ) : (
            <div className="card empty-state py-10 text-center">
              <BootstrapIcon name="wallet2" size={32} className="text-primary-500 mx-auto mb-2" />
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-2">Начните вести бюджет</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Создайте счёт и добавьте первую транзакцию — здесь появится сводка и графики.
              </p>
              <div className="flex flex-col gap-2">
                <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => { setActiveTab('accounts'); setShowAccountModal(true); }}>
                  Создать счёт
                </button>
                <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => setShowAddModal(true)}>
                  Добавить транзакцию
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Transactions Tab */}
      {activeTab === 'transactions' && (
        <div className="space-y-2">
          {loading ? (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : transactions.length === 0 ? (
            <div className="card empty-state text-center py-10">
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Пока ни одной транзакции</h2>
              <p className="page-description mt-2 mb-4">Добавьте доход или расход за выбранный месяц.</p>
              <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => setShowAddModal(true)}>Добавить транзакцию</button>
            </div>
          ) : (() => {
            const totalPages = Math.ceil(transactions.length / transactionsPerPage);
            const startIndex = (currentPage - 1) * transactionsPerPage;
            const endIndex = startIndex + transactionsPerPage;
            const paginatedTransactions = transactions.slice(startIndex, endIndex);

            return (
              <>
            {paginatedTransactions.map((tx) => (
              <div
                key={tx.id}
                className="card px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-sm font-semibold ${
                        tx.type === 'income' ? 'text-green-600 dark:text-green-400' : tx.type === 'expense' ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                      }`}>
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '→'}
                        {tx.amount.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: tx.currency,
                        })}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-100 whitespace-nowrap flex-shrink-0">
                        {format(new Date(tx.occurred_at), 'dd.MM.yyyy')}
                      </span>
                    </div>
                    {tx.description && (
                      <div className="text-xs text-gray-900 dark:text-gray-100 truncate mt-0.5">
                        {tx.description}
                      </div>
                    )}
                    {/* Прогресс-бар лимита для расходов */}
                    {tx.type === 'expense' && tx.category_id && (() => {
                      const category = categories.find(c => c.id === tx.category_id);
                      if (!category?.monthly_limit) return null;
                      
                      const spent = categoryExpenses[category.id] || 0;
                      const limit = category.monthly_limit;
                      const percent = (spent / limit) * 100;
                      const isOverLimit = spent > limit;
                      const isNearLimit = percent >= 80 && percent <= 100;
                      
                      return (
                        <div className="mt-2">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-gray-600 dark:text-gray-400">{category.name}</span>
                            <span className={`text-xs font-medium ${
                              isOverLimit ? 'text-red-600 dark:text-red-400' : isNearLimit ? 'text-yellow-600 dark:text-yellow-400' : 'text-gray-600 dark:text-gray-400'
                            }`}>
                              {percent.toFixed(0)}%
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                            <div
                              className={`h-1.5 rounded-full transition-all ${
                                isOverLimit
                                  ? 'bg-red-500'
                                  : isNearLimit
                                  ? 'bg-yellow-500'
                                  : 'bg-green-500'
                              }`}
                              style={{ width: `${Math.min(percent, 100)}%` }}
                            />
                          </div>
                          {/* Дополнительная информация о лимите */}
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            {spent.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} / {limit.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                  <button
                    onClick={() => handleDeleteTransaction(tx.id)}
                    aria-label="Удалить транзакцию"
                    className="flex-shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded-lg"
                  >
                    <BootstrapIcon name="trash" size={16} />
                  </button>
                </div>
              </div>
            ))}
            
            {/* Пагинация для мобильной версии */}
            {totalPages > 1 && (
              <div className="mt-4 flex flex-col items-center space-y-3">
                <div className="text-xs text-gray-600 dark:text-gray-400">
                  Страница {currentPage} из {totalPages}
                </div>
                <div className="flex items-center space-x-2 w-full">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg active:bg-gray-50 dark:active:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] flex items-center justify-center"
                  >
                    <BootstrapIcon name="chevron-left" size={16} className="mr-1" />
                    Назад
                  </button>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg active:bg-gray-50 dark:active:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] flex items-center justify-center"
                  >
                    Вперед
                    <BootstrapIcon name="chevron-right" size={16} className="ml-1" />
                  </button>
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Показано {startIndex + 1}-{Math.min(endIndex, transactions.length)} из {transactions.length}
                </div>
              </div>
            )}
            </>
            );
          })()}
        </div>
      )}

      {/* Accounts Tab */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Счета</h2>
            <button
              onClick={() => setShowAccountModal(true)}
              aria-label="Создать счёт"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-primary-600 text-white rounded-lg active:bg-primary-700"
            >
              <BootstrapIcon name="plus-lg" size={20} />
            </button>
          </div>
          {accounts.length === 0 ? (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">
              Счетов пока нет. Создайте первый счет.
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map((account) => (
                <div
                  key={account.id}
                  className="card p-4 flex justify-between items-center"
                >
                  <div>
                    <div className="font-medium text-gray-900 dark:text-gray-100">{account.title}</div>
                    <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                      {account.currency} {account.is_savings && '(Сбережения)'}
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteAccount(account.id)}
                    aria-label={`Удалить счёт «${account.title}»`}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded-lg"
                  >
                    <BootstrapIcon name="trash" size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Categories Tab */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Категории</h2>
            <button
              onClick={() => setShowCategoryModal(true)}
              aria-label="Создать категорию"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-primary-600 text-white rounded-lg active:bg-primary-700"
            >
              <BootstrapIcon name="plus-lg" size={20} />
            </button>
          </div>
          <div className="space-y-4">
            <div className="card p-4">
              <h3 className="text-md font-semibold mb-3 text-gray-900 dark:text-gray-100">
                Категории доходов ({incomeCategories.length})
              </h3>
              {incomeCategories.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Нет категорий доходов</p>
              ) : (
                <div className="space-y-2">
                  {incomeCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between py-2 px-2 rounded hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      <span className="text-sm text-gray-700 dark:text-gray-300">{cat.name}</span>
                      <button
                        onClick={() => handleDeleteCategory(cat.id)}
                        aria-label={`Удалить категорию «${cat.name}»`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                      >
                        <BootstrapIcon name="trash" size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card p-4">
              <h3 className="text-md font-semibold mb-3 text-gray-900 dark:text-gray-100">
                Категории расходов ({expenseCategories.length})
              </h3>
              {expenseCategories.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Нет категорий расходов</p>
              ) : (
                <div className="space-y-2">
                  {expenseCategories.map((cat) => {
                    const spent = categoryExpenses[cat.id] || 0;
                    const limit = cat.monthly_limit;
                    const percent = limit ? (spent / limit) * 100 : 0;
                    const isOverLimit = limit && spent > limit;
                    const isNearLimit = limit && percent >= 80 && percent <= 100;
                    
                    return (
                      <div
                        key={cat.id}
                        className="py-2 px-2 rounded hover:bg-gray-50 dark:hover:bg-gray-700"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{cat.name}</span>
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => setEditingCategory(cat)}
                              aria-label={`Редактировать категорию «${cat.name}»`}
                              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-blue-600 dark:text-blue-400 active:bg-blue-50 dark:active:bg-blue-900/20 rounded"
                              title="Редактировать категорию"
                            >
                              <BootstrapIcon name="pencil" size={16} />
                            </button>
                            <button
                              onClick={() => handleDeleteCategory(cat.id)}
                        aria-label={`Удалить категорию «${cat.name}»`}
                              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                            >
                              <BootstrapIcon name="trash" size={16} />
                            </button>
                          </div>
                        </div>
                        {limit && (
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className={`${isOverLimit ? 'text-red-600 dark:text-red-400' : isNearLimit ? 'text-yellow-600 dark:text-yellow-400' : 'text-gray-600 dark:text-gray-400'}`}>
                                Потрачено: {spent.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} / {limit.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                              </span>
                              <span className={`font-medium ${isOverLimit ? 'text-red-600 dark:text-red-400' : isNearLimit ? 'text-yellow-600 dark:text-yellow-400' : 'text-gray-600 dark:text-gray-400'}`}>
                                {percent.toFixed(0)}%
                              </span>
                            </div>
                            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                              <div
                                className={`h-2 rounded-full transition-all ${
                                  isOverLimit
                                    ? 'bg-red-500'
                                    : isNearLimit
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                                }`}
                                style={{ width: `${Math.min(percent, 100)}%` }}
                              />
                            </div>
                          </div>
                        )}
                        {!limit && (
                          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                            Лимит не установлен
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Obligations Tab */}
      {activeTab === 'obligations' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Обязательные платежи</h2>
          </div>
          {loading ? (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : obligations.length === 0 ? (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">Обязательных платежей пока нет</div>
          ) : (
            <div className="space-y-3">
              {obligations.map((obligation) => {
                const dueDate = new Date(obligation.due_date);
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                dueDate.setHours(0, 0, 0, 0);
                const isOverdue = !obligation.is_done && dueDate < today;
                const isDone = obligation.is_done;
                return (
                  <div
                    key={obligation.id}
                    className={`bg-white dark:bg-gray-800 rounded-lg p-4 shadow ${
                      isDone ? 'bg-green-50 dark:bg-green-900/20' : isOverdue ? 'bg-red-50 dark:bg-red-900/20' : ''
                    }`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1">
                        <div className="font-medium text-gray-900 dark:text-gray-100">{obligation.title}</div>
                        <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                          {format(new Date(obligation.due_date), 'dd.MM.yyyy')}
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            aria-label={`Платёж «${obligation.title}» выполнен`}
                            checked={obligation.is_done}
                            onChange={(e) => handleUpdateObligation(obligation.id, e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className={`w-11 h-6 rounded-full peer transition-colors ${
                            isDone
                              ? 'bg-green-500 peer-checked:bg-green-600'
                              : isOverdue
                              ? 'bg-red-500 peer-checked:bg-red-600'
                              : 'bg-gray-200 dark:bg-gray-700 peer-checked:bg-primary-600'
                          } peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 dark:peer-focus:ring-primary-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600`}></div>
                        </label>
                        <button
                          onClick={() => handleDeleteObligation(obligation.id)}
                          aria-label={`Удалить платёж «${obligation.title}»`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded"
                        >
                          <BootstrapIcon name="trash" size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="text-lg font-bold text-gray-900 dark:text-gray-100">
                      {obligation.amount.toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: obligation.currency,
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="card p-4">
            <div className="space-y-3">
              <div>
                <label htmlFor="budget-mobile-obligation-title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-mobile-obligation-title"
                  type="text"
                  value={newObligation.title}
                  onChange={(e) => setNewObligation({ ...newObligation, title: e.target.value })}
                  className="input min-h-[44px]"
                  placeholder="Напр. Кредит"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="budget-mobile-obligation-date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Дата</label>
                  <DatePicker
                    id="budget-mobile-obligation-date"
                    label="Дата обязательного платежа"
                    value={newObligation.due_date}
                    onChange={(value) => setNewObligation({ ...newObligation, due_date: value })}
                    placeholder="дд.мм.гггг"
                  />
                </div>
                <div>
                  <label htmlFor="budget-mobile-obligation-amount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Сумма</label>
                  <input
                    id="budget-mobile-obligation-amount"
                    type="number"
                    step="0.01"
                    value={newObligation.amount || ''}
                    onChange={(e) => setNewObligation({ ...newObligation, amount: parseFloat(e.target.value) || 0 })}
                    className="input min-h-[44px]"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <button
                onClick={handleCreateObligation}
                className="w-full min-h-[44px] px-4 py-2 bg-primary-600 text-white rounded-lg active:bg-primary-700"
              >
                Добавить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Year Tab */}
      {activeTab === 'year' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Годовой обзор</h2>
            <div className="flex items-center space-x-2">
              <label htmlFor="budget-mobile-year" className="text-sm font-medium text-gray-700 dark:text-gray-300">Год:</label>
              <YearPicker id="budget-mobile-year" className="w-28 min-w-0" value={selectedYear} onChange={setSelectedYear} />
            </div>
          </div>
          {yearLoading ? (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : yearSummary ? (
            <YearDashboard
              data={yearSummary}
              onCategoryClick={(category, type) => {
                toast.success(`Категория: ${category} (${type === 'income' ? 'Доходы' : 'Расходы'})`);
              }}
              onMonthClick={(month) => {
                const yearStr = selectedYear.toString();
                const monthStr = month.toString().padStart(2, '0');
                setSelectedMonth(`${yearStr}-${monthStr}`);
                setActiveTab('transactions');
              }}
            />
          ) : (
            <div className="card empty-state text-center py-8 text-gray-500 dark:text-gray-400">Нет данных за выбранный год</div>
          )}
        </div>
      )}
      </div>

      {/* Add Transaction Modal */}
      {showAddModal && (
        <Modal
          isOpen
          onClose={() => { setShowAddModal(false); setShowAccountModal(false); setShowCategoryModal(false); setEditingCategory(null); }}
          title={showAddModal ? 'Новая транзакция' : showAccountModal ? 'Новый счёт' : showCategoryModal ? 'Новая категория' : 'Редактировать категорию'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">

            <div className="space-y-4">
              <div>
                <label htmlFor="budget-mobile-transaction-type" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Тип
                </label>
                <select
                  id="budget-mobile-transaction-type"
                  value={newTransaction.type}
                  onChange={(e) => {
                    const newType = e.target.value as 'income' | 'expense' | 'transfer';
                    const savingsAccount = accounts.find((a) => a.is_savings);
                    setNewTransaction({
                      ...newTransaction,
                      type: newType,
                      contra_account_id: newType === 'transfer' ? (savingsAccount?.id ?? newTransaction.contra_account_id) : 0,
                      category_id: newType === 'transfer' ? 0 : newTransaction.category_id,
                    });
                  }}
                  className="input min-h-[44px]"
                >
                  <option value="expense">Расход</option>
                  <option value="income">Доход</option>
                  <option value="transfer">Перевод (пополнение или снятие сбережений)</option>
                </select>
              </div>

              <div>
                <label htmlFor="budget-mobile-transaction-account" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {newTransaction.type === 'transfer' ? 'Счёт отправителя' : 'Счёт'}
                </label>
                <select
                  id="budget-mobile-transaction-account"
                  value={newTransaction.account_id}
                  onChange={(e) => setNewTransaction({ ...newTransaction, account_id: parseInt(e.target.value) })}
                  className="input min-h-[44px]"
                >
                  <option value={0}>Выберите счёт</option>
                  {accounts
                    .filter((acc) => newTransaction.type !== 'transfer' || acc.id !== newTransaction.contra_account_id)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.title} {acc.is_savings && '(Сбережения)'}
                      </option>
                    ))}
                </select>
              </div>

              {newTransaction.type === 'transfer' && (
                <div>
                  <label htmlFor="budget-mobile-transaction-recipient" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Счёт получателя
                  </label>
                  <select
                    id="budget-mobile-transaction-recipient"
                    value={newTransaction.contra_account_id}
                    onChange={(e) =>
                      setNewTransaction({
                        ...newTransaction,
                        contra_account_id: parseInt(e.target.value),
                      })
                    }
                    className="input min-h-[44px]"
                  >
                    <option value={0}>Выберите счёт</option>
                    {accounts
                      .filter((acc) => acc.id !== newTransaction.account_id)
                      .map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.title} {acc.is_savings && '(Сбережения)'}
                        </option>
                      ))}
                  </select>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Пополнение: счёт сбережений — получатель. Снятие: счёт сбережений — отправитель. Переводы не меняют баланс.
                  </p>
                </div>
              )}

              {newTransaction.type !== 'transfer' && (
                <div>
                  <label htmlFor="budget-mobile-transaction-category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Категория
                  </label>
                  <select
                    id="budget-mobile-transaction-category"
                    value={newTransaction.category_id}
                    onChange={(e) => setNewTransaction({ ...newTransaction, category_id: parseInt(e.target.value) })}
                    className="input min-h-[44px]"
                  >
                    <option value={0}>Выберите категорию</option>
                    {(newTransaction.type === 'income' ? incomeCategories : expenseCategories).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="budget-mobile-transaction-amount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Сумма
                </label>
                <input
                  id="budget-mobile-transaction-amount"
                  type="number"
                  step="0.01"
                  value={newTransaction.amount || ''}
                  onChange={(e) => setNewTransaction({ ...newTransaction, amount: parseFloat(e.target.value) || 0 })}
                  className="input min-h-[44px]"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label htmlFor="budget-mobile-transaction-date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Дата
                </label>
                <DatePicker
                  id="budget-mobile-transaction-date"
                  label="Дата транзакции"
                  value={newTransaction.occurred_at}
                  onChange={(value) => setNewTransaction({ ...newTransaction, occurred_at: value })}
                  className="w-full"
                  placeholder="дд.мм.гггг"
                />
              </div>

              <div>
                <label htmlFor="budget-mobile-transaction-description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Описание
                </label>
                <input
                  id="budget-mobile-transaction-description"
                  type="text"
                  value={newTransaction.description}
                  onChange={(e) => setNewTransaction({ ...newTransaction, description: e.target.value })}
                  className="input min-h-[44px]"
                  placeholder="Описание (необязательно)"
                />
              </div>

              <div className="flex space-x-3 pt-4 pb-4">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 min-h-[44px] px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-700 dark:text-gray-300 active:bg-gray-50 dark:active:bg-gray-700"
                >
                  Отмена
                </button>
                <button
                  onClick={handleCreateTransaction}
                  className="flex-1 min-h-[44px] px-4 py-2 bg-primary-600 text-white rounded-lg active:bg-primary-700"
                >
                  Создать
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Account Modal */}
      {showAccountModal && (
        <Modal
          isOpen
          onClose={() => { setShowAddModal(false); setShowAccountModal(false); setShowCategoryModal(false); setEditingCategory(null); }}
          title={showAddModal ? 'Новая транзакция' : showAccountModal ? 'Новый счёт' : showCategoryModal ? 'Новая категория' : 'Редактировать категорию'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-mobile-account-title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-mobile-account-title"
                  type="text"
                  value={newAccount.title}
                  onChange={(e) => setNewAccount({ ...newAccount, title: e.target.value })}
                  className="input min-h-[44px]"
                  placeholder="Название счета"
                />
              </div>
              <div>
                <label htmlFor="budget-mobile-account-currency" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Валюта</label>
                <select
                  id="budget-mobile-account-currency"
                  value={newAccount.currency}
                  onChange={(e) => setNewAccount({ ...newAccount, currency: e.target.value })}
                  className="input min-h-[44px]"
                >
                  <option value="RUB">RUB</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Сберегательный счёт"
                  aria-pressed={newAccount.is_savings}
                  onClick={() => setNewAccount({ ...newAccount, is_savings: !newAccount.is_savings })}
                  className={`h-5 w-5 rounded border-2 flex items-center justify-center shrink-0 ${
                    newAccount.is_savings
                      ? 'bg-green-500 border-green-500 text-white'
                      : 'border-gray-300 dark:border-gray-500'
                  }`}
                >
                  {newAccount.is_savings ? <Check className="h-3 w-3" /> : null}
                </button>
                <span className="ml-2 block text-sm text-gray-700 dark:text-gray-300">
                  Сберегательный счет
                </span>
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowAccountModal(false)}
                className="btn btn-secondary min-h-[44px]"
              >
                Отмена
              </button>
              <button
                onClick={handleCreateAccount}
                className="btn btn-primary min-h-[44px]"
              >
                Создать
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Category Modal */}
      {showCategoryModal && (
        <Modal
          isOpen
          onClose={() => { setShowAddModal(false); setShowAccountModal(false); setShowCategoryModal(false); setEditingCategory(null); }}
          title={showAddModal ? 'Новая транзакция' : showAccountModal ? 'Новый счёт' : showCategoryModal ? 'Новая категория' : 'Редактировать категорию'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-mobile-category-kind" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Тип</label>
                <select
                  id="budget-mobile-category-kind"
                  value={newCategory.kind}
                  onChange={(e) => setNewCategory({ ...newCategory, kind: e.target.value as 'income' | 'expense' })}
                  className="input min-h-[44px]"
                >
                  <option value="income">Доход</option>
                  <option value="expense">Расход</option>
                </select>
              </div>
              <div>
                <label htmlFor="budget-mobile-category-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-mobile-category-name"
                  type="text"
                  value={newCategory.name}
                  onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                  className="input min-h-[44px]"
                  placeholder="Название категории"
                />
              </div>
              {newCategory.kind === 'expense' && (
                <div>
                  <label htmlFor="budget-mobile-category-limit" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Лимит на месяц (руб.)
                  </label>
                  <input
                    id="budget-mobile-category-limit"
                    type="number"
                    step="0.01"
                    min="0"
                    value={newCategory.monthly_limit || ''}
                    onChange={(e) => setNewCategory({ ...newCategory, monthly_limit: e.target.value ? parseFloat(e.target.value) : null })}
                    className="input min-h-[44px]"
                    placeholder="Не установлен"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Оставьте пустым, если лимит не нужен
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowCategoryModal(false)}
                className="btn btn-secondary min-h-[44px]"
              >
                Отмена
              </button>
              <button
                onClick={handleCreateCategory}
                className="btn btn-primary min-h-[44px]"
              >
                Создать
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Category Modal */}
      {editingCategory && (
        <Modal
          isOpen
          onClose={() => { setShowAddModal(false); setShowAccountModal(false); setShowCategoryModal(false); setEditingCategory(null); }}
          title={showAddModal ? 'Новая транзакция' : showAccountModal ? 'Новый счёт' : showCategoryModal ? 'Новая категория' : 'Редактировать категорию'}
          className="max-w-md"
        >
          <div className="space-y-5 pb-safe-bottom">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-mobile-edit-category-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-mobile-edit-category-name"
                  type="text"
                  value={editingCategory.name}
                  onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                  className="input min-h-[44px]"
                  placeholder="Название категории"
                />
              </div>
              {editingCategory.kind === 'expense' && (
                <div>
                  <label htmlFor="budget-mobile-edit-category-limit" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Лимит на месяц (руб.)
                  </label>
                  <input
                    id="budget-mobile-edit-category-limit"
                    type="number"
                    step="0.01"
                    min="0"
                    value={editingCategory.monthly_limit || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, monthly_limit: e.target.value ? parseFloat(e.target.value) : null })}
                    className="input min-h-[44px]"
                    placeholder="Не установлен"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Оставьте пустым, если лимит не нужен
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setEditingCategory(null)}
                className="btn btn-secondary min-h-[44px]"
              >
                Отмена
              </button>
              <button
                onClick={handleUpdateCategory}
                className="btn btn-primary min-h-[44px]"
              >
                Сохранить
              </button>
            </div>
          </div>
        </Modal>
      )}

      {confirmDialog && (
        <ConfirmDialog
          isOpen={confirmDialog.isOpen}
          title={confirmDialog.title}
          message={confirmDialog.message}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(null)}
          confirmText="Удалить"
          cancelText="Отмена"
        />
      )}
    </div>
  );
};

export default BudgetPageMobile;

