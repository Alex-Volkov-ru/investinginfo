import { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, AlertCircle, Calendar } from '../components/LocalIcons';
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

const ObligationsPage = () => {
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
      // Преобразуем пустые строки в undefined для дат
      const blockData = {
        ...newBlock,
        start_date: newBlock.start_date || undefined,
        next_payment: newBlock.next_payment || undefined,
        close_date: newBlock.close_date || undefined,
      };
      const block = await budgetService.createObligationBlock(blockData);
      setBlocks([...blocks, block]);
      resetBlockForm();
      setShowBlockModal(false);
      toast.success('Кредит создан — график платежей заполнен автоматически');
      await loadUpcomingPayments();
    } catch (error) {
      // Ошибка обработана в interceptor
    }
  };

  const handleUpdateBlock = async () => {
    if (!editingBlock || !editingBlock.id) return;

    try {
      // Преобразуем пустые строки в undefined для дат
      const blockData = {
        ...editingBlock,
        start_date: editingBlock.start_date || undefined,
        next_payment: editingBlock.next_payment || undefined,
        close_date: editingBlock.close_date || undefined,
      };
      const updated = await budgetService.updateObligationBlock(editingBlock.id, blockData);
      setBlocks(blocks.map((b) => (b.id === updated.id ? updated : b)));
      setEditingBlock(null);
      setShowBlockModal(false);
      toast.success('Кредитный блок обновлен');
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
    // Плашка должна совпадать с дашбордом: считаем только активные блоки (как backend DEFAULT_OBLIGATION_STATUS)
    const activeBlocks = blocks.filter((b) => b.status === 'Активный');
    const totalBlocks = activeBlocks.reduce((sum, b) => sum + (b.remaining || 0), 0);
    const paidBlocks = activeBlocks.reduce((sum, b) => sum + (b.paid_total || 0), 0);
    return { totalBlocks, paidBlocks };
  };

  const totals = calculateTotals();

  return (
    <div className="space-y-6">
      <div className="page-header flex flex-wrap justify-between items-start gap-4">
        <div>
          <p className="page-eyebrow">Платежи и кредиты</p>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Обязательства</h1>
          <p className="page-description">Остаток долга, графики и ближайшие платежи — под контролем.</p>
        </div>
        <button
          data-tour="obligations-add"
          onClick={() => {
            setEditingBlock(null);
            resetBlockForm();
            setShowBlockModal(true);
          }}
          className="btn btn-primary flex items-center"
        >
          <Plus className="h-5 w-5 mr-2" />
          Кредит
        </button>
      </div>

      {/* Баннер с напоминаниями */}
      {upcomingPayments.length > 0 && (
        <div className={`rounded-[20px] p-4 border ${
          upcomingPayments.some(p => p.is_urgent)
            ? 'bg-red-50 dark:bg-red-900/20 border-red-500'
            : 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-500'
        }`} data-tour="obligations-alerts">
          <div className="flex items-start">
            <AlertCircle className={`h-5 w-5 mr-3 flex-shrink-0 mt-0.5 ${
              upcomingPayments.some(p => p.is_urgent)
                ? 'text-red-600 dark:text-red-400'
                : 'text-yellow-600 dark:text-yellow-400'
            }`} />
            <div className="flex-1">
              <h3 className={`font-semibold mb-2 ${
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
                    <div>
                      <span className="font-medium text-gray-900 dark:text-gray-100">
                        {payment.block_title}
                      </span>
                      <span className="text-sm text-gray-600 dark:text-gray-400 ml-2">
                        {format(new Date(payment.payment_date), 'dd.MM.yyyy')}
                      </span>
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className="font-bold text-gray-900 dark:text-gray-100">
                        {payment.amount.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: 'RUB',
                        })}
                      </span>
                      <span className={`px-2 py-1 text-xs font-bold rounded ${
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-tour="obligations-summary">
        <div className="stat-card">
          <div className="stat-label">Остаток по кредитам</div>
          <div className="stat-value tabular-nums">
            {totals.totalBlocks.toLocaleString('ru-RU', {
              style: 'currency',
              currency: 'RUB',
            })}
          </div>
          <p className="stat-note">По активным обязательствам</p>
        </div>
        <div className="stat-card">
          <div className="stat-label">Оплачено по кредитам</div>
          <div className="stat-value !text-blue-600 dark:!text-blue-400 tabular-nums">
            {totals.paidBlocks.toLocaleString('ru-RU', {
              style: 'currency',
              currency: 'RUB',
            })}
          </div>
          <p className="stat-note">По активным обязательствам</p>
        </div>
      </div>

      {/* Blocks */}
      <div className="space-y-4" data-tour="obligations-blocks">
        {loading ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">Загрузка...</div>
        ) : blocks.length === 0 ? (
          <div className="card empty-state !py-12">
            <Calendar className="h-10 w-10 mx-auto text-primary-500 mb-3" />
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">Нет обязательств</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4 max-w-md mx-auto">
              Добавьте ипотеку, кредит или рассрочку — приложение напомнит о платежах и покажет остаток долга.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => setShowBlockModal(true)}>
              <Plus className="h-4 w-4 mr-2 inline" />
              Добавить обязательство
            </button>
          </div>
        ) : (
          blocks.map((block) => (
              <div key={block.id} className="card">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <div className="flex items-center">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{block.title}</h3>
                      {(() => {
                        const nextPayment = getNextPaymentInfo(block);
                        if (!nextPayment) return null;
                        
                        return (
                          <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ml-2 ${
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
                    <div className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                      Статус: {block.status} | Ставка: {block.rate}%
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => openEditBlock(block)}
                      aria-label={`Редактировать обязательство «${block.title}»`}
                      className="p-2 text-gray-600 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                    >
                      <Edit2 className="h-5 w-5" />
                    </button>
                    <button
                      onClick={() => block.id && handleDeleteBlock(block.id)}
                      aria-label={`Удалить обязательство «${block.title}»`}
                      className="p-2 text-gray-600 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="surface-inset rounded-2xl p-4 grid grid-cols-1 lg:grid-cols-2 gap-6 mb-4">
                  {/* График */}
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">График оплаты</h4>
                    <ObligationChart
                      paid={block.paid_total || 0}
                      remaining={block.remaining || block.total}
                      total={block.total}
                    />
                  </div>

                  {/* Карточки метрик */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">Общая сумма</div>
                      <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                        {block.total.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: 'RUB',
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">Оплачено</div>
                      <div className="text-lg font-semibold text-green-600 dark:text-green-400">
                        {block.paid_total?.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: 'RUB',
                        }) || '0 ₽'}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">Остаток</div>
                      <div className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                        {block.remaining?.toLocaleString('ru-RU', {
                          style: 'currency',
                          currency: 'RUB',
                        }) || block.total.toLocaleString('ru-RU', { style: 'currency', currency: 'RUB' })}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">Прогресс</div>
                      <div className="text-lg font-semibold text-primary-600 dark:text-primary-400">
                        {block.progress_pct?.toFixed(1) || '0'}%
                      </div>
                    </div>
                  </div>
                </div>

                {block.id && (
                  <ObligationPaymentsPanel
                    block={block}
                    onBlockUpdated={handleBlockUpdated}
                  />
                )}
              </div>
            ))
        )}
      </div>

      {/* Confirm Dialog */}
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

      {/* Add/Edit Block Modal */}
      {showBlockModal && (
        <Modal
          isOpen={showBlockModal}
          onClose={() => { setShowBlockModal(false); setEditingBlock(null); resetBlockForm(); }}
          title={editingBlock ? 'Редактировать кредит' : 'Новое обязательство'}
          description="Укажите параметры кредита. Название и общая сумма обязательны."
          className="max-w-2xl !rounded-[20px]"
        >
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Название</label>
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
                  className="input"
                  placeholder="Название кредита"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Общая сумма</label>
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
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ежемесячный платеж</label>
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
                    className="input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ставка (%)</label>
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
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">День платежа</label>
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
                    className="input"
                  />
                </div>
              </div>
              {!editingBlock && newBlock.total > 0 && newBlock.monthly > 0 && (
                <p className="text-sm text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/20 rounded-lg px-3 py-2">
                  После создания автоматически появится график из{' '}
                  <strong>{estimatePaymentCount(newBlock.total, newBlock.monthly, newBlock.rate)}</strong> платежей
                  (день {newBlock.due_day || 15} каждого месяца).
                </p>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Дата выдачи (начало начисления)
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
                  Следующий платёж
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
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Статус</label>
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
                  className="input"
                >
                  <option value="Активный">Активный</option>
                  <option value="Просрочен">Просрочен</option>
                  <option value="Закрыт">Закрыт</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Заметки</label>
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
                  className="input"
                  rows={3}
                  placeholder="Комментарий..."
                />
              </div>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowBlockModal(false);
                  setEditingBlock(null);
                  resetBlockForm();
                }}
                className="btn btn-secondary"
              >
                Отмена
              </button>
              <button
                onClick={editingBlock ? handleUpdateBlock : handleCreateBlock}
                className="btn btn-primary"
              >
                {editingBlock ? 'Сохранить' : 'Создать'}
              </button>
            </div>
        </Modal>
      )}
    </div>
  );
};

export default ObligationsPage;

