import { useState, useEffect } from 'react';
import { Plus, TrendingUp, TrendingDown, ArrowUpCircle, ArrowDownCircle, Trash2, Edit2, ChevronLeft, ChevronRight, Download, Check } from '../components/LocalIcons';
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
import { BudgetExportModal } from '../components/budget/BudgetExportModal';
import { DatePicker } from '../components/DatePicker';
import { YearPicker } from '../components/YearPicker';
import { YearDashboard } from '../components/YearDashboard';

const BudgetPage = () => {
  const [accounts, setAccounts] = useState<BudgetAccount[]>([]);
  const [categories, setCategories] = useState<BudgetCategory[]>([]);
  const [transactions, setTransactions] = useState<BudgetTransaction[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [charts, setCharts] = useState<Charts | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'transactions' | 'summary' | 'accounts' | 'categories' | 'obligations' | 'year'>('summary');
  const [obligations, setObligations] = useState<BudgetObligation[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [yearSummary, setYearSummary] = useState<YearSummary | null>(null);
  const [yearLoading, setYearLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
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
      // Вычисляем даты для выбранного месяца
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
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoading(false);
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
      loadData(); // Перезагружаем данные для обновления графиков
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
      loadData(); // Перезагружаем данные для обновления графиков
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
          loadData(); // Перезагружаем данные для обновления графиков
        } catch (error) {
          // Ошибка обработана в interceptor
        } finally {
          setConfirmDialog(null);
        }
      },
    });
  };

  const handleDeleteTransaction = (transactionId: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Удаление транзакции',
      message: 'Вы уверены, что хотите удалить эту транзакцию?',
      onConfirm: async () => {
        try {
          await budgetService.deleteTransaction(transactionId);
          setTransactions(transactions.filter((t) => t.id !== transactionId));
          toast.success('Транзакция удалена');
          loadData(); // Перезагружаем данные для обновления сводок
        } catch (error) {
          // Ошибка обработана в interceptor
        } finally {
          setConfirmDialog(null);
        }
      },
    });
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
          loadData(); // Перезагружаем данные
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
      const transaction = await budgetService.createTransaction(newTransaction);
      setTransactions([transaction, ...transactions]);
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
      await loadData(); // Перезагружаем для обновления summary
      toast.success('Транзакция создана');
      
      // Проверяем лимит категории, если это расход с категорией
      if (transaction.type === 'expense' && transaction.category_id) {
        const category = categories.find(c => c.id === transaction.category_id);
        if (category?.monthly_limit) {
          const updatedTransactions = await budgetService.getTransactions({
            date_from: `${selectedMonth.split('-')[0]}-${selectedMonth.split('-')[1]}-01`,
            date_to: `${selectedMonth.split('-')[0]}-${selectedMonth.split('-')[1]}-${new Date(parseInt(selectedMonth.split('-')[0]), parseInt(selectedMonth.split('-')[1]), 0).getDate()}`,
          });
          const spent = updatedTransactions
            .filter(tx => tx.type === 'expense' && tx.category_id === transaction.category_id)
            .reduce((sum, tx) => sum + tx.amount, 0);
          
          if (spent > category.monthly_limit) {
            toast.error(`Лимит категории "${category.name}" превышен! Потрачено: ${spent.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} из ${category.monthly_limit.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}`, { duration: 6000 });
          } else if (spent >= category.monthly_limit * 0.9) {
            toast(`Приближение к лимиту категории "${category.name}": ${spent.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })} из ${category.monthly_limit.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}`, { icon: '⚠️', duration: 5000 });
          }
        }
      }
    } catch (error) {
      // Ошибка обработана в interceptor
    }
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

  const handleExportExcel = async (dateFrom: string, dateTo: string) => {
    await budgetService.exportBudgetExcel(dateFrom, dateTo);
    toast.success('Excel-отчёт выгружен');
  };

  return (
    <div className="space-y-6">
      <div className="page-header flex flex-wrap justify-between items-start gap-5">
        <div>
          <p className="page-eyebrow">Личные финансы</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Бюджет</h1>
          <p className="page-description mt-2">Повседневные решения. Уверенность в завтрашнем дне.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Month/Year Selector */}
          <div className="flex flex-wrap items-center gap-2" data-tour="budget-period">
            <label htmlFor="budget-month" className="text-sm font-medium text-gray-500 dark:text-gray-400">Период</label>
            <MonthYearPicker id="budget-month" label="Период бюджета" value={selectedMonth} onChange={setSelectedMonth} />
          </div>
          <div className="flex flex-wrap gap-2" data-tour="budget-toolbar">
            <button
              onClick={() => setShowAccountModal(true)}
              className="btn btn-secondary flex items-center"
            >
              <Plus className="h-5 w-5 mr-2" />
              Счет
            </button>
            <button
              onClick={() => setShowCategoryModal(true)}
              className="btn btn-secondary flex items-center"
            >
              <Plus className="h-5 w-5 mr-2" />
              Категория
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="btn btn-primary flex items-center"
            >
              <Plus className="h-5 w-5 mr-2" />
              Транзакция
            </button>
            <button
              onClick={() => setShowExportModal(true)}
              className="btn btn-secondary flex items-center"
              title="Экспорт доходов и расходов в Excel"
            >
              <Download className="h-5 w-5 mr-2" />
              Excel
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="max-w-full overflow-x-auto" data-tour="budget-tabs">
        <nav className="segmented-control flex w-max min-w-full gap-1" aria-label="Разделы бюджета">
          {[
            { id: 'summary', label: 'Сводка' },
            { id: 'transactions', label: 'Транзакции' },
            { id: 'obligations', label: 'Обязательные платежи' },
            { id: 'year', label: 'Годовой обзор' },
            { id: 'accounts', label: 'Счета' },
            { id: 'categories', label: 'Категории' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              aria-pressed={activeTab === tab.id}
              className="segmented-item min-h-[44px] shrink-0 whitespace-nowrap px-4"
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Summary Tab */}
      <div data-tour="budget-content">
      {activeTab === 'summary' && (
        <div className="space-y-6">
          <div className="section-heading">
            <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Обзор месяца</h2>
            <p className="page-description mt-1">Доходы, расходы и баланс за выбранный период. Категории помогают увидеть, куда движутся деньги.</p>
          </div>
          {!summary && !loading && (
            <div className="card empty-state text-center py-10 px-4">
              <TrendingUp className="h-10 w-10 mx-auto text-primary-500 mb-3" />
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Начните вести бюджет</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 max-w-md mx-auto">
                Создайте счёт и категорию, затем добавьте первую транзакцию — сводка и графики появятся автоматически.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className="btn btn-primary" onClick={() => { setActiveTab('accounts'); setShowAccountModal(true); }}>
                  Создать счёт
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(true)}>
                  Добавить транзакцию
                </button>
              </div>
            </div>
          )}
          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="card stat-card min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="stat-label text-sm text-gray-600 dark:text-gray-400">Доходы</div>
                    <div className="stat-value text-2xl font-semibold tracking-tight tabular-nums break-words text-green-600 dark:text-green-400 mt-1">
                      {summary.income_total.toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: 'RUB',
                      })}
                    </div>
                  </div>
                  <ArrowUpCircle className="h-6 w-6 shrink-0 text-green-600 dark:text-green-400" />
                </div>
              </div>
              <div className="card stat-card min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="stat-label text-sm text-gray-600 dark:text-gray-400">Расходы</div>
                    <div className="stat-value text-2xl font-semibold tracking-tight tabular-nums break-words text-red-600 dark:text-red-400 mt-1">
                      {summary.expense_total.toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: 'RUB',
                      })}
                    </div>
                  </div>
                  <ArrowDownCircle className="h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
                </div>
              </div>
              <div className="card stat-card min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="stat-label text-sm text-gray-600 dark:text-gray-400">Баланс</div>
                    <div className={`stat-value text-2xl font-semibold tracking-tight tabular-nums break-words mt-1 ${
                      summary.net_total >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                    }`}>
                      {summary.net_total.toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: 'RUB',
                      })}
                    </div>
                  </div>
                  {summary.net_total >= 0 ? (
                    <TrendingUp className="h-6 w-6 shrink-0 text-green-600 dark:text-green-400" />
                  ) : (
                    <TrendingDown className="h-6 w-6 shrink-0 text-red-600 dark:text-red-400" />
                  )}
                </div>
              </div>
              <div className="card stat-card min-w-0">
                <div>
                  <div className="stat-label text-sm text-gray-600 dark:text-gray-400">Сбережения</div>
                  <div className="stat-value text-2xl font-semibold tracking-tight tabular-nums break-words text-blue-600 dark:text-blue-400 mt-1 mb-3">
                    {summary.savings.toLocaleString('ru-RU', {
                      style: 'currency',
                      currency: 'RUB',
                    })}
                  </div>
                  <div className="flex gap-2">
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
                      className="btn btn-primary flex-1"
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
                      className="btn btn-secondary flex-1"
                    >
                      Пополнить
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {charts && (
            <IncomeExpenseCharts
              incomeData={charts.income_by_category}
              expenseData={charts.expense_by_category}
            />
          )}
        </div>
      )}

      {/* Transactions Tab */}
      {activeTab === 'transactions' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-gray-100/70 dark:bg-white/5 p-4 mb-4">
            <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              <strong>Транзакции</strong> — список всех финансовых операций за выбранный месяц. 
              Позволяет просматривать доходы, расходы и переводы между счетами с указанием категорий, сумм и дат. 
              Можно добавлять новые транзакции и удалять существующие.
            </p>
          </div>
          <div className="card">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">Транзакции</h2>
          {loading ? (
            <div className="empty-state text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : transactions.length === 0 ? (
            <div className="empty-state rounded-2xl bg-gray-50 dark:bg-white/5 text-center py-10 px-4">
              <p className="font-medium text-gray-900 dark:text-gray-100">Пока ни одной транзакции</p>
              <p className="page-description mt-2 mb-4">Добавьте доход или расход за выбранный месяц.</p>
              <button type="button" className="btn btn-primary" onClick={() => setShowAddModal(true)}>Добавить транзакцию</button>
            </div>
          ) : (() => {
            const totalPages = Math.ceil(transactions.length / transactionsPerPage);
            const startIndex = (currentPage - 1) * transactionsPerPage;
            const endIndex = startIndex + transactionsPerPage;
            const paginatedTransactions = transactions.slice(startIndex, endIndex);

            return (
              <>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Дата</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Тип</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Сумма</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Описание</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Лимит</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase">Действия</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {paginatedTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                        {format(new Date(tx.occurred_at), 'dd.MM.yyyy')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            tx.type === 'income'
                              ? 'bg-green-100 text-green-800'
                              : tx.type === 'expense'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {tx.type === 'income' ? 'Доход' : tx.type === 'expense' ? 'Расход' : 'Перевод'}
                        </span>
                      </td>
                      <td
                        className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${
                          tx.type === 'income' ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {tx.amount.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: tx.currency,
                        })}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-100">{tx.description || '-'}</td>
                      <td className="px-6 py-4 text-sm">
                        {tx.type === 'expense' && tx.category_id && (() => {
                          const category = categories.find(c => c.id === tx.category_id);
                          if (!category?.monthly_limit) return <span className="text-gray-400 dark:text-gray-500">-</span>;
                          
                          const spent = categoryExpenses[category.id] || 0;
                          const limit = category.monthly_limit;
                          const percent = (spent / limit) * 100;
                          const isOverLimit = spent > limit;
                          const isNearLimit = percent >= 80 && percent <= 100;
                          
                          return (
                            <div className="relative group">
                              <div className="flex items-center space-x-2">
                                <div className="flex-1 min-w-[100px]">
                                  <div className="text-xs text-gray-600 dark:text-gray-400 mb-1">{category.name}</div>
                                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 cursor-pointer">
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
                              </div>
                              {/* Tooltip при наведении */}
                              <div className="absolute left-0 top-full mt-2 hidden group-hover:block z-50 w-64 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white text-xs rounded-lg shadow-xl">
                                <div className="font-bold mb-2 text-sm text-gray-900 dark:text-white">{category.name}</div>
                                <div className="space-y-1">
                                  <div className="flex justify-between">
                                    <span className="text-gray-600 dark:text-gray-300">Потрачено:</span>
                                    <span className="font-medium text-gray-900 dark:text-white">{spent.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-600 dark:text-gray-300">Лимит:</span>
                                    <span className="font-medium text-gray-900 dark:text-white">{limit.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}</span>
                                  </div>
                                  <div className="flex justify-between pt-1 border-t border-gray-200 dark:border-gray-700">
                                    <span className="text-gray-600 dark:text-gray-300">Использовано:</span>
                                    <span className={`font-bold ${isOverLimit ? 'text-red-600 dark:text-red-400' : isNearLimit ? 'text-yellow-600 dark:text-yellow-400' : 'text-green-600 dark:text-green-400'}`}>
                                      {percent.toFixed(1)}%
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                        {tx.type !== 'expense' && <span className="text-gray-400 dark:text-gray-500">-</span>}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <button
                          onClick={() => handleDeleteTransaction(tx.id)}
                          aria-label="Удалить транзакцию"
                          className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-600"
                          title="Удалить транзакцию"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            {/* Пагинация */}
            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between">
                <div className="stat-label text-sm text-gray-600 dark:text-gray-400">
                  Показано {startIndex + 1}-{Math.min(endIndex, transactions.length)} из {transactions.length}
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center"
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Предыдущая
                  </button>
                  <div className="flex items-center space-x-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                      if (
                        page === 1 ||
                        page === totalPages ||
                        (page >= currentPage - 2 && page <= currentPage + 2)
                      ) {
                        return (
                          <button
                            key={page}
                            onClick={() => setCurrentPage(page)}
                            className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                              currentPage === page
                                ? 'bg-primary-600 dark:bg-primary-500 text-white'
                                : 'text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                            }`}
                          >
                            {page}
                          </button>
                        );
                      } else if (
                        page === currentPage - 3 ||
                        page === currentPage + 3
                      ) {
                        return (
                          <span key={page} className="px-2 text-gray-500 dark:text-gray-400">
                            ...
                          </span>
                        );
                      }
                      return null;
                    })}
                  </div>
                  <button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center"
                  >
                    Следующая
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </button>
                </div>
              </div>
            )}
            </>
            );
          })()}
          </div>
        </div>
      )}

      {/* Accounts Tab */}
      {activeTab === 'accounts' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-gray-100/70 dark:bg-white/5 p-4 mb-4">
            <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              <strong>Счета</strong> — управление вашими финансовыми счетами (банковские карты, наличные, сберегательные счета и т.д.). 
              Позволяет создавать новые счета, указывать валюту и отмечать счета как сберегательные. 
              Все транзакции привязываются к конкретным счетам для точного учета средств.
            </p>
          </div>
          <div className="card">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">Счета</h2>
          {accounts.length === 0 ? (
            <div className="empty-state text-center py-8 text-gray-500 dark:text-gray-400">
              Счетов пока нет. Создайте первый счет.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {accounts.map((account) => (
                <div
                  key={account.id}
                  className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 bg-white dark:bg-gray-800 relative"
                >
                  <button
                    onClick={() => handleDeleteAccount(account.id)}
                    aria-label={`Удалить счёт «${account.title}»`}
                    className="absolute top-2 right-2 text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-600"
                    title="Удалить счет"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <div className="font-medium text-gray-900 dark:text-gray-100">{account.title}</div>
                  <div className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    {account.currency} {account.is_savings && '(Сбережения)'}
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        </div>
      )}

      {/* Obligations Tab */}
      {activeTab === 'obligations' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-gray-100/70 dark:bg-white/5 p-4 mb-4">
            <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              <strong>Обязательные платежи</strong> — управление регулярными обязательными платежами (кредиты, коммунальные услуги, подписки и т.д.). 
              Позволяет отслеживать сроки платежей, отмечать выполненные обязательства и видеть общую сумму обязательств за период.
            </p>
          </div>
          {/* Form for adding obligation */}
          <div className="card">
            <h2 className="section-heading text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">Обязательные платежи</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div>
                <label htmlFor="budget-obligation-title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Название
                </label>
                <input
                  id="budget-obligation-title"
                  type="text"
                  value={newObligation.title}
                  onChange={(e) => setNewObligation({ ...newObligation, title: e.target.value })}
                  className="input"
                  placeholder="Напр. Кредит"
                />
              </div>
              <div>
                <label htmlFor="budget-obligation-date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Дата
                </label>
                <DatePicker
                  id="budget-obligation-date"
                  label="Дата обязательного платежа"
                  value={newObligation.due_date}
                  onChange={(value) => setNewObligation({ ...newObligation, due_date: value })}
                  placeholder="дд.мм.гггг"
                />
              </div>
              <div>
                <label htmlFor="budget-obligation-amount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Сумма
                </label>
                <input
                  id="budget-obligation-amount"
                  type="number"
                  step="0.01"
                  value={newObligation.amount || ''}
                  onChange={(e) =>
                    setNewObligation({ ...newObligation, amount: parseFloat(e.target.value) || 0 })
                  }
                  className="input"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label htmlFor="budget-obligation-currency" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Валюта
                </label>
                <input
                  id="budget-obligation-currency"
                  type="text"
                  value={newObligation.currency}
                  onChange={(e) => setNewObligation({ ...newObligation, currency: e.target.value.toUpperCase() })}
                  className="input"
                  maxLength={3}
                />
              </div>
            </div>
            <button
              onClick={async () => {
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
                } catch (error) {
                  // Ошибка обработана в interceptor
                }
              }}
              className="btn btn-primary mt-4"
            >
              Добавить
            </button>
          </div>

          {/* Obligations Table */}
          <div className="card">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Дата
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Название
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Сумма
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Готово
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Действия
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {obligations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">
                        Обязательных платежей пока нет
                      </td>
                    </tr>
                  ) : (
                    obligations.map((obligation) => {
                      const dueDate = new Date(obligation.due_date);
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      dueDate.setHours(0, 0, 0, 0);
                      const isOverdue = !obligation.is_done && dueDate < today;
                      const isDone = obligation.is_done;

                      // Определяем цвет строки
                      let rowClass = 'hover:bg-gray-50 dark:hover:bg-gray-700';
                      let textClass = 'text-gray-900 dark:text-gray-100';
                      if (isDone) {
                        rowClass = 'bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30';
                        textClass = 'text-green-900 dark:text-green-100';
                      } else if (isOverdue) {
                        rowClass = 'bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30';
                        textClass = 'text-red-900 dark:text-red-100';
                      }

                      return (
                        <tr key={obligation.id} className={rowClass}>
                          <td className={`px-4 py-3 whitespace-nowrap text-sm ${textClass}`}>
                            {format(new Date(obligation.due_date), 'dd.MM.yyyy')}
                          </td>
                          <td className={`px-4 py-3 whitespace-nowrap text-sm ${textClass}`}>
                            {obligation.title}
                          </td>
                          <td className={`px-4 py-3 whitespace-nowrap text-sm ${textClass}`}>
                            {obligation.amount.toLocaleString('ru-RU', {
                              style: 'currency',
                              currency: obligation.currency,
                            })}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                aria-label={`Платёж «${obligation.title}» выполнен`}
                                checked={obligation.is_done}
                                onChange={async (e) => {
                                  try {
                                    const updated = await budgetService.updateObligation(obligation.id, {
                                      is_done: e.target.checked,
                                    });
                                    setObligations(
                                      obligations.map((o) => (o.id === updated.id ? updated : o))
                                    );
                                  } catch (error) {
                                    // Ошибка обработана в interceptor
                                  }
                                }}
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
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm">
                            <button
                              onClick={() => {
                                setConfirmDialog({
                                  isOpen: true,
                                  title: 'Удаление платежа',
                                  message: `Вы уверены, что хотите удалить "${obligation.title}"?`,
                                  onConfirm: async () => {
                                    try {
                                      await budgetService.deleteObligation(obligation.id);
                                      setObligations(obligations.filter((o) => o.id !== obligation.id));
                                      setConfirmDialog(null);
                                      toast.success('Платеж удален');
                                    } catch (error) {
                                      // Ошибка обработана в interceptor
                                    }
                                  },
                                });
                              }}
                              className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-600 flex items-center"
                            >
                              <Trash2 className="h-4 w-4 mr-1" />
                              Удалить
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <td colSpan={5} className="px-4 py-3 text-sm font-medium text-gray-900 dark:text-gray-100">
                      <div className="flex justify-between items-center">
                        <div>
                          <span className="text-gray-600 dark:text-gray-400">Итого за период: </span>
                          <span className="font-bold">
                            {obligations.reduce((sum, o) => sum + o.amount, 0).toLocaleString('ru-RU', {
                              style: 'currency',
                              currency: 'RUB',
                            })}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-600 dark:text-gray-400">Осталось: </span>
                          <span className="font-bold">
                            {obligations
                              .filter((o) => !o.is_done)
                              .reduce((sum, o) => sum + o.amount, 0)
                              .toLocaleString('ru-RU', {
                                style: 'currency',
                                currency: 'RUB',
                              })}
                          </span>
                        </div>
                      </div>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Year Dashboard Tab */}
      {activeTab === 'year' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-gray-100/70 dark:bg-white/5 p-4 mb-4">
            <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              <strong>Годовой обзор</strong> — комплексная аналитика за выбранный год. 
              Показывает динамику доходов и расходов по месяцам, распределение по категориям, топ категорий, 
              статистику по сбережениям и балансу. Помогает анализировать финансовые тренды и планировать бюджет на следующий год.
            </p>
          </div>
          <div className="flex items-center justify-between">
            <h2 className="section-heading text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Годовой обзор</h2>
            <div className="flex items-center space-x-2">
              <label htmlFor="budget-year" className="text-sm font-medium text-gray-700 dark:text-gray-300">Год:</label>
              <YearPicker
                id="budget-year"
                value={selectedYear}
                onChange={setSelectedYear}
              />
            </div>
          </div>

          {yearLoading ? (
            <div className="empty-state text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
          ) : yearSummary ? (
            <YearDashboard
              data={yearSummary}
              onCategoryClick={(category, type) => {
                // Переключаемся на вкладку транзакций с фильтром по категории
                // Можно добавить модальное окно с детализацией позже
                toast.success(`Категория: ${category} (${type === 'income' ? 'Доходы' : 'Расходы'})`);
              }}
              onMonthClick={(month) => {
                // Переключаемся на вкладку транзакций с выбранным месяцем
                const yearStr = selectedYear.toString();
                const monthStr = month.toString().padStart(2, '0');
                setSelectedMonth(`${yearStr}-${monthStr}`);
                setActiveTab('transactions');
              }}
            />
          ) : (
            <div className="empty-state text-center py-8 text-gray-500 dark:text-gray-400">
              Нет данных за выбранный год
            </div>
          )}
        </div>
      )}

      {/* Categories Tab */}
      {activeTab === 'categories' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-gray-100/70 dark:bg-white/5 p-4 mb-4">
            <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-400">
              <strong>Категории</strong> — система классификации доходов и расходов. 
              Позволяет создавать категории для группировки транзакций (например, "Продукты", "Транспорт", "Зарплата"). 
              Категории используются для анализа структуры бюджета и построения графиков распределения средств.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="card">
            <h2 className="section-heading text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
              Категории доходов ({incomeCategories.length})
            </h2>
            {incomeCategories.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Нет категорий доходов</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {incomeCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between py-2 px-2 rounded hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                  >
                    <span className="text-sm text-gray-900 dark:text-gray-100">{cat.name}</span>
                    <button
                      onClick={() => handleDeleteCategory(cat.id)}
                      aria-label={`Удалить категорию «${cat.name}»`}
                      className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-600 transition-colors"
                      title="Удалить категорию"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <h2 className="section-heading text-lg font-semibold mb-4 text-gray-900 dark:text-gray-100">
              Категории расходов ({expenseCategories.length})
            </h2>
            {expenseCategories.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Нет категорий расходов</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {expenseCategories.map((cat) => {
                  const spent = categoryExpenses[cat.id] || 0;
                  const limit = cat.monthly_limit;
                  const percent = limit ? (spent / limit) * 100 : 0;
                  const isOverLimit = limit && spent > limit;
                  const isNearLimit = limit && percent >= 80 && percent <= 100;
                  
                  return (
                    <div
                      key={cat.id}
                      className="py-2 px-2 rounded hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{cat.name}</span>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setEditingCategory(cat)}
                            aria-label={`Редактировать категорию «${cat.name}»`}
                            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-600 transition-colors"
                            title="Редактировать категорию"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteCategory(cat.id)}
                      aria-label={`Удалить категорию «${cat.name}»`}
                            className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-600 transition-colors"
                            title="Удалить категорию"
                          >
                            <Trash2 className="h-4 w-4" />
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
      </div>

      {/* Add Transaction Modal */}
      {showAddModal && (
        <Modal
          isOpen
          onClose={() => { setShowAddModal(false); setShowAccountModal(false); setShowCategoryModal(false); setEditingCategory(null); }}
          title={showAddModal ? 'Новая транзакция' : showAccountModal ? 'Новый счёт' : showCategoryModal ? 'Новая категория' : 'Редактировать категорию'}
          className="max-w-md"
        >
          <div className="space-y-5">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-transaction-type" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Тип
                </label>
                <select
                  id="budget-transaction-type"
                  value={newTransaction.type}
                  onChange={(e) => {
                    const newType = e.target.value as any;
                    setNewTransaction({
                      ...newTransaction,
                      type: newType,
                      contra_account_id: newType === 'transfer' ? newTransaction.contra_account_id : 0,
                      category_id: newType === 'transfer' ? 0 : newTransaction.category_id,
                    });
                  }}
                  className="input"
                >
                  <option value="income">Доход</option>
                  <option value="expense">Расход</option>
                  <option value="transfer">Перевод (пополнение или снятие сбережений)</option>
                </select>
              </div>
              <div>
                <label htmlFor="budget-transaction-account" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {newTransaction.type === 'transfer' ? 'Счет отправителя' : 'Счет'}
                </label>
                <select
                  id="budget-transaction-account"
                  value={newTransaction.account_id}
                  onChange={(e) =>
                    setNewTransaction({ ...newTransaction, account_id: parseInt(e.target.value) })
                  }
                  className="input"
                >
                  <option value={0}>Выберите счет</option>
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
                  <label htmlFor="budget-transaction-recipient" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Счет получателя
                  </label>
                  <select
                    id="budget-transaction-recipient"
                    value={newTransaction.contra_account_id}
                    onChange={(e) =>
                      setNewTransaction({
                        ...newTransaction,
                        contra_account_id: parseInt(e.target.value),
                      })
                    }
                    className="input"
                  >
                    <option value={0}>Выберите счет</option>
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
                  <label htmlFor="budget-transaction-category" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Категория
                  </label>
                  <select
                    id="budget-transaction-category"
                    value={newTransaction.category_id}
                    onChange={(e) =>
                      setNewTransaction({ ...newTransaction, category_id: parseInt(e.target.value) })
                    }
                    className="input"
                  >
                    <option value={0}>Выберите категорию</option>
                    {(newTransaction.type === 'income' ? incomeCategories : expenseCategories).map(
                      (cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      )
                    )}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="budget-transaction-amount" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Сумма
                </label>
                <input
                  id="budget-transaction-amount"
                  type="number"
                  step="0.01"
                  value={newTransaction.amount || ''}
                  onChange={(e) =>
                    setNewTransaction({ ...newTransaction, amount: parseFloat(e.target.value) || 0 })
                  }
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="budget-transaction-date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Дата</label>
                <DatePicker
                  id="budget-transaction-date"
                  label="Дата транзакции"
                  value={newTransaction.occurred_at}
                  onChange={(value) =>
                    setNewTransaction({ ...newTransaction, occurred_at: value })
                  }
                  placeholder="дд.мм.гггг"
                />
              </div>
              <div>
                <label htmlFor="budget-transaction-description" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Описание</label>
                <textarea
                  id="budget-transaction-description"
                  value={newTransaction.description}
                  onChange={(e) =>
                    setNewTransaction({ ...newTransaction, description: e.target.value })
                  }
                  className="input"
                  rows={3}
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button onClick={() => setShowAddModal(false)} className="btn btn-secondary">
                Отмена
              </button>
              <button onClick={handleCreateTransaction} className="btn btn-primary">
                Создать
              </button>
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
          <div className="space-y-5">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-account-title" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-account-title"
                  type="text"
                  value={newAccount.title}
                  onChange={(e) => setNewAccount({ ...newAccount, title: e.target.value })}
                  className="input"
                  placeholder="Название счета"
                />
              </div>
              <div>
                <label htmlFor="budget-account-currency" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Валюта</label>
                <select
                  id="budget-account-currency"
                  value={newAccount.currency}
                  onChange={(e) => setNewAccount({ ...newAccount, currency: e.target.value })}
                  className="input"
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
                      : 'border-gray-300 dark:border-gray-500 hover:border-green-500'
                  }`}
                >
                  {newAccount.is_savings ? <Check className="h-3 w-3" /> : null}
                </button>
                <span className="ml-2 block text-sm text-gray-700">
                  Сберегательный счет
                </span>
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button onClick={() => setShowAccountModal(false)} className="btn btn-secondary">
                Отмена
              </button>
              <button onClick={handleCreateAccount} className="btn btn-primary">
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
          <div className="space-y-5">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-category-kind" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Тип</label>
                <select
                  id="budget-category-kind"
                  value={newCategory.kind}
                  onChange={(e) =>
                    setNewCategory({ ...newCategory, kind: e.target.value as 'income' | 'expense' })
                  }
                  className="input"
                >
                  <option value="income">Доход</option>
                  <option value="expense">Расход</option>
                </select>
              </div>
              <div>
                <label htmlFor="budget-category-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-category-name"
                  type="text"
                  value={newCategory.name}
                  onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })}
                  className="input"
                  placeholder="Название категории"
                />
              </div>
              {newCategory.kind === 'expense' && (
                <div>
                  <label htmlFor="budget-category-limit" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Лимит на месяц (руб.)
                  </label>
                  <input
                    id="budget-category-limit"
                    type="number"
                    step="0.01"
                    min="0"
                    value={newCategory.monthly_limit || ''}
                    onChange={(e) => setNewCategory({ ...newCategory, monthly_limit: e.target.value ? parseFloat(e.target.value) : null })}
                    className="input"
                    placeholder="Не установлен"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Оставьте пустым, если лимит не нужен
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button onClick={() => setShowCategoryModal(false)} className="btn btn-secondary">
                Отмена
              </button>
              <button onClick={handleCreateCategory} className="btn btn-primary">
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
          <div className="space-y-5">
            <div className="space-y-4">
              <div>
                <label htmlFor="budget-edit-category-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
                <input
                  id="budget-edit-category-name"
                  type="text"
                  value={editingCategory.name}
                  onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                  className="input"
                  placeholder="Название категории"
                />
              </div>
              {editingCategory.kind === 'expense' && (
                <div>
                  <label htmlFor="budget-edit-category-limit" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Лимит на месяц (руб.)
                  </label>
                  <input
                    id="budget-edit-category-limit"
                    type="number"
                    step="0.01"
                    min="0"
                    value={editingCategory.monthly_limit || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, monthly_limit: e.target.value ? parseFloat(e.target.value) : null })}
                    className="input"
                    placeholder="Не установлен"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Оставьте пустым, если лимит не нужен
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button onClick={() => setEditingCategory(null)} className="btn btn-secondary">
                Отмена
              </button>
              <button onClick={handleUpdateCategory} className="btn btn-primary">
                Сохранить
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm Dialog */}
      <BudgetExportModal
        isOpen={showExportModal}
        defaultMonth={selectedMonth}
        onClose={() => setShowExportModal(false)}
        onExport={handleExportExcel}
      />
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

export default BudgetPage;

