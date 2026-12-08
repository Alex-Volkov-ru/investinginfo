import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { BootstrapIcon } from '../BootstrapIcon';
import { Modal } from '../ui/Modal';
import { Tooltip } from '../ui/Tooltip';
import toast from 'react-hot-toast';
import { ObligationBlock, ObligationPayment, PaymentBreakdown } from '../../types';
import { budgetService } from '../../services/budgetService';
import { DatePicker } from '../DatePicker';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  applyEarlyRepayment,
  applyScheduleToBlock,
  compareScheduleRows,
  formatPaymentAmount,
  trimTrailingEmptyPayments,
} from '../../lib/obligationUtils';
import { notifyObligationsUpdated } from '../../lib/obligationsEvents';

export type ScheduleModalMode = 'view' | 'edit';

interface ObligationScheduleModalProps {
  isOpen: boolean;
  mode: ScheduleModalMode;
  block: ObligationBlock;
  onClose: () => void;
  onModeChange: (mode: ScheduleModalMode) => void;
  onBlockUpdated: (block: ObligationBlock) => void;
}

function formatPaymentDate(date?: string): string {
  if (!date) return '—';
  return format(new Date(date), 'd MMM yyyy', { locale: ru });
}

export function ObligationScheduleModal({
  isOpen,
  mode,
  block,
  onClose,
  onModeChange,
  onBlockUpdated,
}: ObligationScheduleModalProps) {
  const blockId = block.id!;
  const [draft, setDraft] = useState<ObligationPayment[]>([]);
  const [saving, setSaving] = useState(false);
  const [closeConfirm, setCloseConfirm] = useState(false);

  const storedPayments = useMemo(
    () => trimTrailingEmptyPayments(block.payments || []),
    [block.payments]
  );

  useEffect(() => {
    if (!isOpen) return;
    const base = storedPayments.length ? storedPayments : block.payments || [];
    setDraft(JSON.parse(JSON.stringify(base)));
  }, [isOpen, block.payments, storedPayments]);

  const isEdit = mode === 'edit';
  const rows = isEdit ? draft : storedPayments;
  const baselineDraft = useMemo(
    () =>
      JSON.stringify(
        (storedPayments.length ? storedPayments : block.payments || []).map((p) => ({
          n: p.n,
          ok: Boolean(p.ok),
          date: p.date || null,
          amount: Number(p.amount || 0),
          note: p.note || '',
        }))
      ),
    [storedPayments, block.payments]
  );
  const draftSnapshot = useMemo(
    () =>
      JSON.stringify(
        draft.map((p) => ({
          n: p.n,
          ok: Boolean(p.ok),
          date: p.date || null,
          amount: Number(p.amount || 0),
          note: p.note || '',
        }))
      ),
    [draft]
  );
  const isDirty = isEdit && draftSnapshot !== baselineDraft;

  // Разбивка оплаченных платежей: проценты / тело / остаток (B7)
  const breakdownByN = useMemo(() => {
    const map = new Map<number, PaymentBreakdown>();
    (block.breakdown || []).forEach((b) => map.set(b.n, b));
    return map;
  }, [block.breakdown]);

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setCloseConfirm(true);
      return;
    }
    onClose();
  };

  const persistPayments = async (paymentsToSave: ObligationPayment[], closeAfter = false) => {
    setSaving(true);
    try {
      const updated = await budgetService.updateObligationBlock(blockId, {
        ...block,
        payments: paymentsToSave,
      });
      onBlockUpdated(updated);
      notifyObligationsUpdated();
      if (closeAfter) {
        onClose();
        toast.success('График сохранён');
      }
    } catch {
      // interceptor
    } finally {
      setSaving(false);
    }
  };

  const savePayments = (paymentsToSave: ObligationPayment[]) =>
    void persistPayments(paymentsToSave, true);

  const fillDraft = () => {
    setDraft(applyScheduleToBlock(block));
    toast.success('Даты и суммы подставлены');
  };

  const addRow = () => {
    const maxN = draft.length > 0 ? Math.max(...draft.map((p) => p.n)) : 0;
    setDraft([
      ...draft,
      {
        n: maxN + 1,
        ok: false,
        date: format(new Date(), 'yyyy-MM-dd'),
        amount: block.monthly || 0,
        note: '',
      },
    ]);
  };

  const updateRow = (n: number, patch: Partial<ObligationPayment>) => {
    setDraft(draft.map((p) => (p.n === n ? { ...p, ...patch } : p)));
  };

  const removeRow = (n: number) => {
    setDraft(draft.filter((p) => p.n !== n));
  };

  const togglePaid = (payment: ObligationPayment) => {
    const updated = (block.payments || []).map((p) =>
      (payment.id && p.id === payment.id) || p.n === payment.n
        ? {
            ...p,
            ok: !p.ok,
            date: p.date || format(new Date(), 'yyyy-MM-dd'),
            amount: p.amount || block.monthly || 0,
          }
        : p
    );
    void persistPayments(updated, false);
  };

  // Досрочное погашение по банковскому сценарию (B10): дата + сумма + режим
  // ('term' — сократить срок, 'payment' — уменьшить платёж); график пересчитывается.
  const [earlyOpen, setEarlyOpen] = useState(false);
  const [efDate, setEfDate] = useState('');
  const [efAmount, setEfAmount] = useState('');
  const [efMode, setEfMode] = useState<'term' | 'payment'>('term');
  const [efPaid, setEfPaid] = useState(true);

  const openEarlyForm = () => {
    setEfDate(format(new Date(), 'yyyy-MM-dd'));
    setEfAmount(String(block.monthly || ''));
    setEfMode('term');
    setEfPaid(true);
    setEarlyOpen(true);
  };

  const applyEarly = () => {
    const amount = Number(efAmount);
    if (!efDate || !amount || amount <= 0) {
      toast.error('Укажите дату и сумму досрочного погашения');
      return;
    }
    setDraft(
      applyEarlyRepayment(block, draft, { date: efDate, amount, mode: efMode, paid: efPaid })
    );
    setEarlyOpen(false);
    toast.success(
      efMode === 'term'
        ? 'Досрочное погашение добавлено: срок сокращён'
        : 'Досрочное погашение добавлено: платёж уменьшен'
    );
  };

  const startEdit = () => {
    setDraft(JSON.parse(JSON.stringify(storedPayments.length ? storedPayments : block.payments || [])));
    onModeChange('edit');
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      busy={saving}
      title={isEdit ? 'Редактирование графика' : 'График платежей'}
      description={
        <>
          {block.title}
          {!isEdit && rows.length > 0 && (
            <span className="ml-2">· {rows.filter((p) => p.ok).length}/{rows.length} оплачено</span>
          )}
        </>
      }
      className="max-w-3xl"
      contentClassName="!p-0 flex flex-col"
    >

        {/* Панель действий (редактирование) */}
        {isEdit && (
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 px-4 sm:px-6 py-3 border-b border-[var(--border)] shrink-0">
            <button
              type="button"
              onClick={fillDraft}
              disabled={saving || !block.start_date || !block.monthly}
              className="btn btn-sm btn-outline min-h-[44px] sm:min-h-0"
            >
              <BootstrapIcon name="calendar-plus" className="h-4 w-4 mr-1.5 inline" />
              Автозаполнение
            </button>
            <button
              type="button"
              onClick={addRow}
              className="btn btn-sm btn-outline min-h-[44px] sm:min-h-0"
            >
              <BootstrapIcon name="plus-lg" className="h-4 w-4 mr-1.5 inline" />
              Добавить платёж
            </button>
            <Tooltip content="Добавить досрочное погашение и пересчитать будущие платежи" className="col-span-2 sm:col-span-1">
              <button
                type="button"
                onClick={openEarlyForm}
                disabled={saving}
                className="btn btn-sm btn-outline min-h-[44px] w-full sm:min-h-0"
              >
                <BootstrapIcon name="cash-stack" className="h-4 w-4 mr-1.5 inline" />
                Досрочное погашение
              </button>
            </Tooltip>
          </div>
        )}

        {/* Форма досрочного погашения (редактирование) */}
        {isEdit && earlyOpen && (
          <div className="px-4 sm:px-6 py-3 border-b border-[var(--border)] bg-[var(--surface-secondary)] shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-start">
              <div className="min-w-0">
                <label className="text-xs text-[var(--text-secondary)] mb-1 block">Дата</label>
                <DatePicker
                  value={efDate}
                  label="Дата досрочного погашения"
                  disabled={saving}
                  onChange={(value) => setEfDate(value || '')}
                  className="w-full"
                  placeholder="дд.мм.гггг"
                />
              </div>
              <div className="min-w-0">
                <label className="text-xs text-[var(--text-secondary)] mb-1 block">Сумма, ₽</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={efAmount}
                  aria-label="Сумма досрочного погашения, ₽"
                  disabled={saving}
                  onChange={(e) => setEfAmount(e.target.value)}
                  className="input w-full"
                />
              </div>
              <div className="min-w-0">
                <label className="text-xs text-[var(--text-secondary)] mb-1 block">Пересчёт</label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEfMode('term')}
                    className={`btn btn-sm flex-1 min-h-[44px] sm:min-h-0 ${efMode === 'term' ? 'btn-primary' : 'btn-outline'}`}
                  >
                    Сократить срок
                  </button>
                  <button
                    type="button"
                    onClick={() => setEfMode('payment')}
                    className={`btn btn-sm flex-1 min-h-[44px] sm:min-h-0 ${efMode === 'payment' ? 'btn-primary' : 'btn-outline'}`}
                  >
                    Уменьшить платёж
                  </button>
                </div>
              </div>
              <div className="min-w-0">
                <label className="text-xs text-[var(--text-secondary)] mb-1 block">Статус платежа</label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEfPaid(true)}
                    className={`btn btn-sm flex-1 min-h-[44px] sm:min-h-0 ${efPaid ? 'btn-primary' : 'btn-outline'}`}
                  >
                    Оплачен
                  </button>
                  <button
                    type="button"
                    onClick={() => setEfPaid(false)}
                    className={`btn btn-sm flex-1 min-h-[44px] sm:min-h-0 ${!efPaid ? 'btn-primary' : 'btn-outline'}`}
                  >
                    Не оплачен
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              {efPaid
                ? 'Сумма уменьшит остаток: будущие платежи пересчитаются от нового остатка.'
                : 'Строка добавится как неоплаченная: остаток и будущие платежи не изменятся.'}
            </p>
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={applyEarly}
                className="btn btn-sm btn-primary min-h-[44px] sm:min-h-0"
              >
                Применить
              </button>
              <button
                type="button"
                onClick={() => setEarlyOpen(false)}
                className="btn btn-sm btn-secondary min-h-[44px] sm:min-h-0"
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {/* Таблица */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-6 py-3 min-h-0">
          {rows.length === 0 ? (
            <div className="text-center py-12 text-[var(--text-secondary)]">
              <p className="mb-4">Платежей пока нет</p>
              {isEdit && (
                <button type="button" onClick={fillDraft} className="btn btn-primary">
                  <BootstrapIcon name="calendar-plus" className="h-4 w-4 mr-2 inline" />
                  Создать из параметров кредита
                </button>
              )}
            </div>
          ) : isEdit ? (
            <>
              {/* Мобильные карточки */}
              <div className="sm:hidden space-y-3">
                {[...draft].sort((a, b) => a.n - b.n).map((payment) => (
                  <div
                    key={payment.n}
                    className="rounded-lg border border-[var(--border)] p-3 space-y-3 bg-[var(--surface)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[var(--text-secondary)]">Платёж №{payment.n}</span>
                      <button
                        type="button"
                        onClick={() => removeRow(payment.n)}
                        className="p-2 rounded-lg text-red-500 active:bg-red-50 dark:active:bg-red-900/20 min-h-[44px] min-w-[44px] flex items-center justify-center"
                        aria-label={`Удалить платёж №${payment.n}`}
                      >
                        <BootstrapIcon name="trash" className="h-4 w-4" />
                      </button>
                    </div>
                    <div>
                      <label className="text-xs text-[var(--text-secondary)] mb-1 block">Дата</label>
                      <DatePicker
                        value={payment.date ? format(new Date(payment.date), 'yyyy-MM-dd') : ''}
                        label={`Дата платежа №${payment.n}`}
                        disabled={saving}
                        onChange={(value) => updateRow(payment.n, { date: value || undefined })}
                        className="w-full"
                        placeholder="дд.мм.гггг"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-[var(--text-secondary)] mb-1 block">Сумма, ₽</label>
                      <input
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        value={payment.amount || ''}
                        aria-label={`Сумма платежа №${payment.n}, ₽`}
                        disabled={saving}
                        onChange={(e) =>
                          updateRow(payment.n, { amount: parseFloat(e.target.value) || 0 })
                        }
                        className="input py-2.5 w-full min-h-[44px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => updateRow(payment.n, { ok: !payment.ok })}
                      className={`flex items-center gap-2 min-h-[44px] text-sm ${
                        payment.ok
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    aria-pressed={Boolean(payment.ok)}
                    aria-label={`${payment.ok ? 'Снять оплату' : 'Отметить оплаченным'}, платёж №${payment.n}`}
                    >
                      <span
                        className={`h-5 w-5 rounded border-2 flex items-center justify-center shrink-0 ${
                          payment.ok
                            ? 'bg-green-500 border-green-500 text-white'
                            : 'border-[var(--border)]'
                        }`}
                      >
                        {payment.ok ? <BootstrapIcon name="check-lg" className="h-3 w-3" /> : null}
                      </span>
                      Оплачен
                    </button>
                  </div>
                ))}
              </div>
              {/* Десктоп — таблица */}
              <div className="hidden sm:block overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="min-w-full text-sm">
                <thead className="bg-[var(--surface-secondary)] sticky top-0 z-10">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium text-[var(--text-secondary)] w-10">№</th>
                    <th className="px-3 py-2.5 text-left font-medium text-[var(--text-secondary)] min-w-[150px]">Дата</th>
                    <th className="px-3 py-2.5 text-left font-medium text-[var(--text-secondary)] w-32">Сумма, ₽</th>
                    <th className="px-3 py-2.5 text-center font-medium text-[var(--text-secondary)] w-24">Оплачен</th>
                    <th className="px-2 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {[...draft].sort((a, b) => a.n - b.n).map((payment) => (
                    <tr key={payment.n} className="bg-[var(--surface)]">
                      <td className="px-3 py-2 text-[var(--text-secondary)] font-medium">{payment.n}</td>
                      <td className="px-3 py-2">
                        <DatePicker
                          value={payment.date ? format(new Date(payment.date), 'yyyy-MM-dd') : ''}
                          label={`Дата платежа №${payment.n}`}
                          disabled={saving}
                          onChange={(value) => updateRow(payment.n, { date: value || undefined })}
                          className="w-full min-w-[140px]"
                          placeholder="дд.мм.гггг"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          step="0.01"
                          value={payment.amount || ''}
                          aria-label={`Сумма платежа №${payment.n}, ₽`}
                          disabled={saving}
                          onChange={(e) =>
                            updateRow(payment.n, { amount: parseFloat(e.target.value) || 0 })
                          }
                          className="input py-1.5 w-full"
                        />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => updateRow(payment.n, { ok: !payment.ok })}
                          className={`mx-auto h-5 w-5 rounded border-2 flex items-center justify-center ${
                            payment.ok
                              ? 'bg-green-500 border-green-500 text-white'
                              : 'border-[var(--border)] hover:border-green-500'
                          }`}
                      aria-pressed={Boolean(payment.ok)}
                      aria-label={`${payment.ok ? 'Снять оплату' : 'Отметить оплаченным'}, платёж №${payment.n}`}
                        >
                          {payment.ok ? <BootstrapIcon name="check-lg" className="h-3 w-3" /> : null}
                        </button>
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => removeRow(payment.n)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                          aria-label={`Удалить платёж №${payment.n}`}
                        >
                          <BootstrapIcon name="trash" className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <div className="space-y-2">
              {[...rows].sort(compareScheduleRows).map((payment) => (
                <div
                  key={payment.n}
                  className={`flex items-center gap-3 p-3 rounded-lg border ${
                    payment.ok
                      ? 'bg-green-50/60 dark:bg-green-900/10 border-green-200 dark:border-green-800/50'
                      : 'bg-[var(--surface-secondary)] border-[var(--border)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => togglePaid(payment)}
                    disabled={saving}
                    className={`shrink-0 h-11 w-11 rounded-lg border-2 flex items-center justify-center ${
                      payment.ok
                        ? 'bg-green-500 border-green-500 text-white'
                        : 'border-[var(--border)] hover:border-green-500'
                    }`}
                    aria-pressed={Boolean(payment.ok)}
                          aria-label={`${payment.ok ? 'Снять оплату' : 'Отметить оплаченным'}, платёж №${payment.n}`}
                  >
                    {payment.ok ? <BootstrapIcon name="check-lg" className="h-3.5 w-3.5" /> : null}
                  </button>
                  <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-3 gap-1 sm:gap-4 text-sm">
                    <span className="text-[var(--text-secondary)]">№{payment.n}</span>
                    <span className="text-[var(--text)]">{formatPaymentDate(payment.date)}</span>
                    <span className="font-semibold text-[var(--text)] col-span-2 sm:col-span-1">
                      {formatPaymentAmount(payment.amount)}
                    </span>
                    {payment.ok &&
                      (() => {
                        const bd = breakdownByN.get(payment.n);
                        if (!bd) return null;
                        return (
                          <span className="col-span-2 sm:col-span-3 text-xs text-[var(--text-secondary)]">
                            в т.ч. проценты {formatPaymentAmount(bd.interest)} · тело{' '}
                            {formatPaymentAmount(bd.principal)} · остаток{' '}
                            {formatPaymentAmount(bd.remaining_after)}
                          </span>
                        );
                      })()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Подвал */}
        <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap sm:justify-end gap-2 px-4 sm:px-6 py-4 pb-safe-bottom border-t border-[var(--border)] shrink-0 bg-[var(--surface-secondary)] rounded-b-2xl sm:rounded-b-xl">
          {isEdit ? (
            <>
              <button
                type="button"
                onClick={() => savePayments(draft)}
                disabled={saving || draft.length === 0}
                className="btn btn-primary w-full sm:w-auto min-h-[44px]"
              >
                Сохранить график
              </button>
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="btn btn-secondary w-full sm:w-auto min-h-[44px]"
              >
                Отмена
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={startEdit}
                className="btn btn-primary w-full sm:w-auto min-h-[44px]"
              >
                <BootstrapIcon name="pencil" className="h-4 w-4 mr-2 inline" />
                Изменить график
              </button>
              <button
                type="button"
                onClick={requestClose}
                className="btn btn-secondary w-full sm:w-auto min-h-[44px]"
              >
                Закрыть
              </button>
            </>
          )}
        </div>

      {/* Подтверждение закрытия с несохранёнными изменениями */}
      <ConfirmDialog
        isOpen={closeConfirm}
        title="Несохранённые изменения"
        message="Есть несохранённые изменения. Закрыть без сохранения?"
        confirmText="Закрыть"
        cancelText="Остаться"
        confirmButtonClass="btn-danger"
        onConfirm={() => {
          setCloseConfirm(false);
          onClose();
        }}
        onCancel={() => setCloseConfirm(false)}
      />
    </Modal>
  );
}
