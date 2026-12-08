import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { format, isValid, lastDayOfMonth, parseISO, subMonths } from 'date-fns';
import { MonthYearPicker } from '../MonthYearPicker';
import { DatePicker } from '../DatePicker';
import { Modal } from '../ui/Modal';

type ExportMode = 'month' | 'range';

interface BudgetExportModalProps {
  isOpen: boolean;
  defaultMonth: string;
  onClose: () => void;
  onExport: (dateFrom: string, dateTo: string) => Promise<void>;
}

function monthBounds(monthValue: string): { from: string; to: string } {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthValue)) return { from: '', to: '' };
  const date = parseISO(`${monthValue}-01`);
  if (!isValid(date)) return { from: '', to: '' };
  return { from: format(date, 'yyyy-MM-dd'), to: format(lastDayOfMonth(date), 'yyyy-MM-dd') };
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value));
}

export function BudgetExportModal({ isOpen, defaultMonth, onClose, onExport }: BudgetExportModalProps) {
  const formId = useId();
  const monthId = useId();
  const fromId = useId();
  const toId = useId();
  const [mode, setMode] = useState<ExportMode>('month');
  const [monthValue, setMonthValue] = useState(defaultMonth);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const baseMonth = monthBounds(defaultMonth).from ? defaultMonth : format(new Date(), 'yyyy-MM');

  useEffect(() => {
    if (!isOpen) return;
    setMode('month');
    setMonthValue(baseMonth);
    const bounds = monthBounds(baseMonth);
    setDateFrom(bounds.from);
    setDateTo(bounds.to);
    setError('');
  }, [isOpen, baseMonth]);

  const previewPeriod = useMemo(() => mode === 'month' ? monthBounds(monthValue) : { from: dateFrom, to: dateTo }, [mode, monthValue, dateFrom, dateTo]);
  const hasDates = validDate(previewPeriod.from) && validDate(previewPeriod.to);
  const isValidRange = hasDates && previewPeriod.from <= previewPeriod.to;

  const applyPreset = (preset: 'current' | 'previous') => {
    const base = parseISO(`${baseMonth}-01`);
    const value = format(preset === 'previous' ? subMonths(base, 1) : base, 'yyyy-MM');
    setMonthValue(value);
    const bounds = monthBounds(value);
    setDateFrom(bounds.from);
    setDateTo(bounds.to);
  };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidRange || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError('');
    try {
      await onExport(previewPeriod.from, previewPeriod.to);
      onClose();
    } catch {
      setError('Не удалось выгрузить данные. Попробуйте ещё раз.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Экспорт в Excel"
      description="Выберите период для выгрузки доходов и расходов."
      busy={loading}
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary min-h-[44px]" onClick={onClose} disabled={loading}>Отмена</button>
          <button type="submit" form={formId} className="btn btn-primary min-h-[44px]" disabled={loading || !isValidRange}>
            {loading ? 'Выгрузка…' : 'Выгрузить Excel'}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
        <fieldset disabled={loading} className="min-w-0 space-y-5">
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Период выгрузки</legend>
            <div className="flex gap-1 rounded-2xl bg-[var(--surface-secondary)] p-1">
              <button type="button" aria-pressed={mode === 'month'} onClick={() => setMode('month')} className={`btn flex-1 min-h-[44px] ${mode === 'month' ? 'btn-primary' : 'btn-secondary'}`}>По месяцу</button>
              <button type="button" aria-pressed={mode === 'range'} onClick={() => setMode('range')} className={`btn flex-1 min-h-[44px] ${mode === 'range' ? 'btn-primary' : 'btn-secondary'}`}>Произвольный период</button>
            </div>
          </fieldset>
          {mode === 'month' ? (
            <div className="space-y-3">
              <div>
                <label htmlFor={monthId} className="mb-1 block text-xs text-[var(--text-secondary)]">Месяц выгрузки</label>
                <MonthYearPicker id={monthId} label="Месяц выгрузки" value={monthValue} onChange={setMonthValue} disabled={loading} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary min-h-[44px] text-xs" onClick={() => applyPreset('current')}>Текущий на странице</button>
                <button type="button" className="btn btn-secondary min-h-[44px] text-xs" onClick={() => applyPreset('previous')}>Прошлый месяц</button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={fromId} className="mb-1 block text-xs text-[var(--text-secondary)]">С</label>
                <DatePicker id={fromId} label="Дата начала периода" value={dateFrom} onChange={setDateFrom} className="w-full" disabled={loading} />
              </div>
              <div>
                <label htmlFor={toId} className="mb-1 block text-xs text-[var(--text-secondary)]">По</label>
                <DatePicker id={toId} label="Дата окончания периода" value={dateTo} onChange={setDateTo} className="w-full" disabled={loading} />
              </div>
            </div>
          )}
        </fieldset>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-3 text-sm text-[var(--text-secondary)]" aria-live="polite">
          Период:{' '}
          <span className="font-medium text-[var(--text)]">
            {hasDates ? `${format(parseISO(previewPeriod.from), 'dd.MM.yyyy')} — ${format(parseISO(previewPeriod.to), 'dd.MM.yyyy')}` : '—'}
          </span>
        </div>
        {!isValidRange && (
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            {hasDates ? 'Дата начала должна быть не позже даты окончания.' : mode === 'month' ? 'Выберите месяц выгрузки.' : 'Укажите дату начала и окончания.'}
          </p>
        )}
        {error && <p role="alert" className="text-sm text-[var(--text)]">{error}</p>}
        {loading && <p role="status" className="text-sm text-[var(--text-secondary)]">Подготовка файла Excel…</p>}
      </form>
    </Modal>
  );
}
