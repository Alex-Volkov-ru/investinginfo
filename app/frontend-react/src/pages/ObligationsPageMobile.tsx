import { useState, useEffect } from 'react';
import { BootstrapIcon } from '../components/BootstrapIcon';
import { AlertCircle, Calendar, Plus } from '../components/LocalIcons';
import { budgetService } from '../services/budgetService';
import { ObligationBlock, UpcomingPayment } from '../types';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { ObligationChart } from '../components/ObligationChart';
import { DatePicker } from '../components/DatePicker';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { ObligationPaymentsPanel } from '../components/obligations/ObligationPaymentsPanel';
import { estimatePaymentCount } from '../lib/obligationUtils';

const ObligationsPageMobile = () => {
  const [blocks, setBlocks] = useState<ObligationBlock[]>([]);
  const [loading, setLoading] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ObligationBlock | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
  const [upcomingPayments, setUpcomingPayments] = useState<UpcomingPayment[]>([]);

  const [newBlock, setNewBlock] = useState<ObligationBlock>({
    title: '',
    total: 0,
    monthly: 0,
    rate: 0,
    due_day: 15,
    start_date: format(new Date(), 'yyyy-MM-dd'),
    next_payment: '',
    close_date: '',
    status: 'Активный',
    notes: '',
    payments: [],
  });

  useEffect(() => {
    loadData();
    loadUpcomingPayments();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const blocksData = await budgetService.getObligationBlocks();
      setBlocks(blocksData);
    } catch (error) {
      // Ошибка обработана в interceptor
    } finally {
      setLoading(false);
    }
  };

  const loadUpcomingPayments = async () => {
    try {
      const data = await budgetService.getUpcomingPayments(7);
      setUpcomingPayments(data);
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const getNextPaymentInfo = (block: ObligationBlock): UpcomingPayment | null => {
    // Ищем в списке upcomingPayments
    const found = upcomingPayments.find(p => p.block_id === block.id);
    if (found) return found;

    // Если не нашли, вычисляем локально
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Ищем первый неоплаченный платеж
    const unpaid = (block.payments || [])
      .filter(p => !p.ok && p.date)
      .sort((a, b) => new Date(a.date!).getTime() - new Date(b.date!).getTime());
    
    if (unpaid.length > 0) {
      const nextDate = new Date(unpaid[0].date!);
      const daysUntil = Math.ceil((nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      
      if (daysUntil >= 0 && daysUntil <= 7) {
        return {
          block_id: block.id!,
          block_title: block.title || '',
          payment_date: unpaid[0].date!,
          amount: unpaid[0].amount,
          days_until: daysUntil,
          is_urgent: daysUntil <= 1,
          is_warning: daysUntil > 1 && daysUntil <= 3,
        };
      }
    }
    
    return null;
  };

  const handleBlockUpdated = (updated: ObligationBlock) => {
    setBlocks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    void loadUpcomingPayments();
  };

  const handleCreateBlock = async () => {
    if (!newBlock.title?.trim() || !newBlock.total) {
      toast.error('Заполните обязательные поля');
      return;
    }

    try {
      const blockData = {
        ...newBlock,
        start_date: newBlock.start_date || undefined,
        next_payment: newBlock.next_payment || undefined,
        close_date: newBlock.close_date || undefined,
      };
      await budgetService.createObligationBlock(blockData);
      resetBlockForm();
      setShowBlockModal(false);
      toast.success('Кредит создан — график платежей заполнен');
      await loadData();
      await loadUpcomingPayments();
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleUpdateBlock = async () => {
    if (!editingBlock || !editingBlock.id) return;

    try {
      const blockData = {
        ...editingBlock,
        start_date: editingBlock.start_date || undefined,
        next_payment: editingBlock.next_payment || undefined,
        close_date: editingBlock.close_date || undefined,
      };
      await budgetService.updateObligationBlock(editingBlock.id, blockData);
      setEditingBlock(null);
      setShowBlockModal(false);
      toast.success('Кредитный блок обновлен');
      await loadData();
      await loadUpcomingPayments();
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleDeleteBlock = async (id: number) => {
    setConfirmAction(() => async () => {
      try {
        await budgetService.deleteObligationBlock(id);
        setBlocks(blocks.filter((b) => b.id !== id));
        toast.success('Кредитный блок удален');
        await loadUpcomingPayments();
        await loadUpcomingPayments();
      } catch (error) {
        // Ошибка обработана в interceptor
      }
    });
    setShowConfirmDialog(true);
  };

  const resetBlockForm = () => {
    setNewBlock({
      title: '',
      total: 0,
      monthly: 0,
      rate: 0,
      due_day: 15,
      start_date: format(new Date(), 'yyyy-MM-dd'),
      next_payment: '',
      close_date: '',
      status: 'Активный',
      notes: '',
      payments: [],
    });
  };

  const openEditBlock = (block: ObligationBlock) => {
    setEditingBlock(block);
    setShowBlockModal(true);
  };

  const calculateTotals = () => {
    const totalBlocks = blocks.reduce((sum, b) => sum + (b.remaining || 0), 0);
    const paidBlocks = blocks.reduce((sum, b) => sum + (b.paid_total || 0), 0);
    return { totalBlocks, paidBlocks };
  };

  const totals = calculateTotals();

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Header */}
      <div className="page-header flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="page-eyebrow">Платежи и кредиты</p>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Обязательства</h1>
          <p className="page-description">Графики и ближайшие платежи.</p>
        </div>
        <button
          data-tour="obligations-add"
          onClick={() => {
            setEditingBlock(null);
            resetBlockForm();
            setShowBlockModal(true);
          }}
          aria-label="Добавить обязательство"
          className="btn btn-primary min-w-[44px] min-h-[44px] !p-3"
        >
          <BootstrapIcon name="plus-lg" size={20} />
        </button>
      </div>

      {/* Баннер с напоминаниями */}
      {upcomingPayments.length > 0 && (
        <div className={`rounded-lg p-3 mb-3 border-l-4 ${
          upcomingPayments.some(p => p.is_urgent)
            ? 'bg-red-50 dark:bg-red-900/20 border-red-500'
            : 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-500'
        }`} data-tour="obligations-alerts">
          <div className="flex items-start">
            <AlertCircle className={`h-4 w-4 mr-2 flex-shrink-0 mt-0.5 ${
              upcomingPayments.some(p => p.is_urgent)
                ? 'text-red-600 dark:text-red-400'
                : 'text-yellow-600 dark:text-yellow-400'
            }`} />
            <div className="flex-1">
              <h3 className={`text-sm font-semibold mb-2 ${
                upcomingPayments.some(p => p.is_urgent)
                  ? 'text-red-900 dark:text-red-100'
                  : 'text-yellow-900 dark:text-yellow-100'
              }`}>
                {upcomingPayments.some(p => p.is_urgent)
                  ? 'Платежи требуют внимания'
                  : 'Ближайшие платежи'}
              </h3>
              <div className="space-y-2">
                {upcomingPayments.map((payment) => (
                  <div
                    key={`${payment.block_id}-${payment.payment_date}`}
                    className="flex justify-between items-center"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-gray-900 dark:text-gray-100 text-sm truncate">
                        {payment.block_title}
                      </div>
                      <div className="text-xs text-gray-600 dark:text-gray-400">
                        {format(new Date(payment.payment_date), 'dd.MM.yyyy')}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 ml-2">
                      <span className="font-bold text-gray-900 dark:text-gray-100 text-sm whitespace-nowrap">
                        {payment.amount.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: 'RUB',
                          maximumFractionDigits: 0,
                        })}
                      </span>
                      <span className={`px-2 py-0.5 text-xs font-bold rounded whitespace-nowrap ${
                        payment.is_urgent
                          ? 'bg-red-500 text-white'
                          : 'bg-yellow-500 text-white'
                      }`}>
                        {payment.days_until === 0 ? 'СЕГОДНЯ' :
                         payment.days_until === 1 ? 'ЗАВТРА' :
                         `${payment.days_until} дн.`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3" data-tour="obligations-summary">
        <div className="stat-card min-w-0 !p-4">
          <div className="stat-label">Остаток</div>
          <div className="text-lg font-semibold tracking-tight tabular-nums break-words text-gray-900 dark:text-gray-100">
            {totals.totalBlocks.toLocaleString('ru-RU', {
              style: 'currency',
              currency: 'RUB',
              maximumFractionDigits: 0,
            })}
          </div>
        </div>
        <div className="stat-card min-w-0 !p-4">
          <div className="stat-label">Оплачено</div>
          <div className="text-lg font-semibold tracking-tight tabular-nums break-words text-blue-600 dark:text-blue-400">
            {totals.paidBlocks.toLocaleString('ru-RU', {
              style: 'currency',
              currency: 'RUB',
              maximumFractionDigits: 0,
            })}
          </div>
        </div>
      </div>

      {/* Blocks List */}
      <div className="space-y-3" data-tour="obligations-blocks">
        {loading ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
        ) : blocks.length === 0 ? (
          <div className="card empty-state !py-10">
            <Calendar className="h-10 w-10 mx-auto text-primary-500 mb-3" />
            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-2">Нет обязательств</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Добавьте кредит или ипотеку — напомним о платежах заранее.
            </p>
            <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => setShowBlockModal(true)}>
              <Plus className="h-4 w-4 mr-2 inline" />
              Добавить
            </button>
          </div>
        ) : (
          blocks.map((block) => (
              <div key={block.id} className="card !p-4">
                {/* Block Header */}
                <div className="flex justify-between items-start mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{block.title}</h3>
                      {(() => {
                        const nextPayment = getNextPaymentInfo(block);
                        if (!nextPayment) return null;
                        
                        return (
                          <div className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            nextPayment.is_urgent
                              ? 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200'
                              : 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200'
                          }`}>
                            <Calendar className="h-3 w-3 mr-1" />
                            {nextPayment.days_until === 0 ? 'Сегодня' :
                             nextPayment.days_until === 1 ? 'Завтра' :
                             `${nextPayment.days_until} дн.`}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                      {block.status} | {block.rate}%
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => openEditBlock(block)}
                      aria-label={`Редактировать обязательство «${block.title}»`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-600 dark:text-gray-400 active:bg-gray-100 dark:active:bg-gray-700 rounded-lg"
                    >
                      <BootstrapIcon name="pencil" size={18} />
                    </button>
                    <button
                      onClick={() => block.id && handleDeleteBlock(block.id)}
                      aria-label={`Удалить обязательство «${block.title}»`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/20 rounded-lg"
                    >
                      <BootstrapIcon name="trash" size={18} />
                    </button>
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <div className="text-xs text-gray-600 dark:text-gray-400">Общая сумма</div>
                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {block.total.toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: 'RUB',
                        maximumFractionDigits: 0,
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600 dark:text-gray-400">Остаток</div>
                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {(block.remaining || block.total).toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: 'RUB',
                        maximumFractionDigits: 0,
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600 dark:text-gray-400">Оплачено</div>
                    <div className="text-sm font-semibold text-green-600">
                      {(block.paid_total || 0).toLocaleString('ru-RU', {
                        style: 'currency',
                        currency: 'RUB',
                        maximumFractionDigits: 0,
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600 dark:text-gray-400">Прогресс</div>
                    <div className="text-sm font-semibold text-primary-600">
                      {block.progress_pct?.toFixed(1) || '0'}%
                    </div>
                  </div>
                </div>

                {/* Chart */}
                <div className="mb-3">
                  <ObligationChart
                    paid={block.paid_total || 0}
                    remaining={block.remaining || block.total}
                    total={block.total}
                  />
                </div>

                {/* Payments */}
                <ObligationPaymentsPanel
                  block={block}
                  onBlockUpdated={handleBlockUpdated}
                  compact
                />
              </div>
          ))
        )}
      </div>

      {/* Confirm Dialog */}
      {showConfirmDialog && (
        <ConfirmDialog
          isOpen={showConfirmDialog}
          title="Удаление кредита"
          message="Кредит и весь его график платежей будут удалены безвозвратно. Восстановить их после удаления нельзя."
          onConfirm={() => {
            if (confirmAction) {
              confirmAction();
            }
            setShowConfirmDialog(false);
            setConfirmAction(null);
          }}
          onCancel={() => {
            setShowConfirmDialog(false);
            setConfirmAction(null);
          }}
          confirmText="Удалить"
          cancelText="Отмена"
          confirmButtonClass="btn-danger"
        />
      )}

      {/* Add/Edit Block Modal */}
      {showBlockModal && (
        <Modal
          isOpen={showBlockModal}
          onClose={() => { setShowBlockModal(false); setEditingBlock(null); resetBlockForm(); }}
          title={editingBlock ? 'Редактировать кредит' : 'Новое обязательство'}
          description="Название и общая сумма обязательны."
          className="max-w-lg !rounded-t-[20px] sm:!rounded-[20px]"
        >

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Название
                </label>
                <input
                  type="text"
                  aria-label="Название обязательства"
                  value={editingBlock?.title || newBlock.title || ''}
                  onChange={(e) => {
                    if (editingBlock) {
                      setEditingBlock({ ...editingBlock, title: e.target.value });
                    } else {
                      setNewBlock({ ...newBlock, title: e.target.value });
                    }
                  }}
                  className="input min-h-[44px]"
                  placeholder="Название кредита"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Общая сумма
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    aria-label="Общая сумма кредита"
                    value={editingBlock?.total || newBlock.total || ''}
                    onChange={(e) => {
                      if (editingBlock) {
                        setEditingBlock({ ...editingBlock, total: parseFloat(e.target.value) || 0 });
                      } else {
                        setNewBlock({ ...newBlock, total: parseFloat(e.target.value) || 0 });
                      }
                    }}
                    className="input min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Ежемесячный платеж
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    aria-label="Ежемесячный платёж"
                    value={editingBlock?.monthly || newBlock.monthly || ''}
                    onChange={(e) => {
                      if (editingBlock) {
                        setEditingBlock({ ...editingBlock, monthly: parseFloat(e.target.value) || 0 });
                      } else {
                        setNewBlock({ ...newBlock, monthly: parseFloat(e.target.value) || 0 });
                      }
                    }}
                    className="input min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Ставка (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    aria-label="Процентная ставка"
                    value={editingBlock?.rate || newBlock.rate || ''}
                    onChange={(e) => {
                      if (editingBlock) {
                        setEditingBlock({ ...editingBlock, rate: parseFloat(e.target.value) || 0 });
                      } else {
                        setNewBlock({ ...newBlock, rate: parseFloat(e.target.value) || 0 });
                      }
                    }}
                    className="input min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    День платежа
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    aria-label="День ежемесячного платежа"
                    value={editingBlock?.due_day || newBlock.due_day || 15}
                    onChange={(e) => {
                      if (editingBlock) {
                        setEditingBlock({ ...editingBlock, due_day: parseInt(e.target.value) || 15 });
                      } else {
                        setNewBlock({ ...newBlock, due_day: parseInt(e.target.value) || 15 });
                      }
                    }}
                    className="input min-h-[44px]"
                  />
                </div>
              </div>

              {!editingBlock && newBlock.total > 0 && newBlock.monthly > 0 && (
                <p className="text-xs text-gray-600 dark:text-gray-400 bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3">
                  После создания автоматически заполним график из{' '}
                  <strong>{estimatePaymentCount(newBlock.total, newBlock.monthly, newBlock.rate)}</strong> платежей
                  (день {newBlock.due_day || 15} каждого месяца).
                </p>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Дата выдачи
                </label>
                <DatePicker
                  label="Дата выдачи кредита"
                  value={
                    editingBlock?.start_date
                      ? format(new Date(editingBlock.start_date), 'yyyy-MM-dd')
                      : newBlock.start_date || format(new Date(), 'yyyy-MM-dd')
                  }
                  onChange={(value) => {
                    if (editingBlock) {
                      setEditingBlock({ ...editingBlock, start_date: value || undefined });
                    } else {
                      setNewBlock({ ...newBlock, start_date: value || undefined });
                    }
                  }}
                  placeholder="дд.мм.гггг"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Следующий платеж
                </label>
                <DatePicker
                  label="Дата следующего платежа"
                  value={
                    editingBlock?.next_payment
                      ? format(new Date(editingBlock.next_payment), 'yyyy-MM-dd')
                      : newBlock.next_payment || ''
                  }
                  onChange={(value) => {
                    if (editingBlock) {
                      setEditingBlock({ ...editingBlock, next_payment: value || undefined });
                    } else {
                      setNewBlock({ ...newBlock, next_payment: value || undefined });
                    }
                  }}
                  placeholder="дд.мм.гггг"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Дата закрытия
                </label>
                <DatePicker
                  label="Дата закрытия кредита"
                  value={
                    editingBlock?.close_date
                      ? format(new Date(editingBlock.close_date), 'yyyy-MM-dd')
                      : newBlock.close_date || ''
                  }
                  onChange={(value) => {
                    if (editingBlock) {
                      setEditingBlock({ ...editingBlock, close_date: value || undefined });
                    } else {
                      setNewBlock({ ...newBlock, close_date: value || undefined });
                    }
                  }}
                  placeholder="дд.мм.гггг"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Статус
                </label>
                <select
                  aria-label="Статус обязательства"
                  value={editingBlock?.status || newBlock.status || 'Активный'}
                  onChange={(e) => {
                    if (editingBlock) {
                      setEditingBlock({ ...editingBlock, status: e.target.value });
                    } else {
                      setNewBlock({ ...newBlock, status: e.target.value });
                    }
                  }}
                  className="input min-h-[44px]"
                >
                  <option value="Активный">Активный</option>
                  <option value="Просрочен">Просрочен</option>
                  <option value="Закрыт">Закрыт</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Заметки
                </label>
                <textarea
                  aria-label="Заметки об обязательстве"
                  value={editingBlock?.notes || newBlock.notes || ''}
                  onChange={(e) => {
                    if (editingBlock) {
                      setEditingBlock({ ...editingBlock, notes: e.target.value });
                    } else {
                      setNewBlock({ ...newBlock, notes: e.target.value });
                    }
                  }}
                  className="input min-h-[44px]"
                  rows={3}
                  placeholder="Комментарий..."
                />
              </div>

              <div className="flex space-x-3 pt-4 pb-4">
                <button
                  onClick={() => {
                    setShowBlockModal(false);
                    setEditingBlock(null);
                    resetBlockForm();
                  }}
                  className="btn btn-secondary flex-1 min-h-[44px]"
                >
                  Отмена
                </button>
                <button
                  onClick={editingBlock ? handleUpdateBlock : handleCreateBlock}
                  className="btn btn-primary flex-1 min-h-[44px]"
                >
                  {editingBlock ? 'Сохранить' : 'Создать'}
                </button>
              </div>
            </div>
        </Modal>
      )}
    </div>
  );
};

export default ObligationsPageMobile;
