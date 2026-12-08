import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { BootstrapIcon } from './BootstrapIcon';
import { Modal } from './ui/Modal';

interface MonthYearPickerProps {
  value: string; // YYYY-MM
  onChange: (value: string) => void;
  className?: string;
  id?: string;
  label?: string;
  disabled?: boolean;
}

const months = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];
const controlClass = 'flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-50';

function readMonth(value: string) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  return match ? { year: Number(match[1]), month: Number(match[2]) - 1 } : null;
}
function displayMonth(value: string) {
  const date = readMonth(value);
  return date ? `${months[date.month]} ${date.year}` : '';
}

export const MonthYearPicker: React.FC<MonthYearPickerProps> = ({
  value, onChange, className = '', id, label = 'Месяц и год', disabled = false,
}) => {
  const generatedId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [year, setYear] = useState(() => readMonth(value)?.year ?? new Date().getFullYear());
  const [focusedMonth, setFocusedMonth] = useState(() => readMonth(value)?.month ?? new Date().getMonth());
  const [inputValue, setInputValue] = useState(() => displayMonth(value));
  const monthRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInputValue(displayMonth(value));
    const date = readMonth(value);
    if (date) { setYear(date.year); setFocusedMonth(date.month); }
  }, [value]);
  useEffect(() => {
    if (isOpen && (document.activeElement === document.body || document.activeElement?.hasAttribute('data-picker-cell'))) {
      monthRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, focusedMonth, year]);

  const openPicker = () => {
    if (disabled) return;
    const date = readMonth(value);
    setYear(date?.year ?? new Date().getFullYear());
    setFocusedMonth(date?.month ?? new Date().getMonth());
    setIsOpen(true);
  };
  const selectMonth = (month: number, selectedYear = year) => {
    const nextValue = `${String(selectedYear).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}`;
    onChange(nextValue);
    setInputValue(displayMonth(nextValue));
    setIsOpen(false);
  };
  const onMonthKeyDown = (event: KeyboardEvent<HTMLButtonElement>, month: number) => {
    let next = month;
    switch (event.key) {
      case 'ArrowLeft': next--; break;
      case 'ArrowRight': next++; break;
      case 'ArrowUp': next -= 3; break;
      case 'ArrowDown': next += 3; break;
      case 'Home': next = 0; break;
      case 'End': next = 11; break;
      case 'PageUp': if (year > 1) setYear(year - 1); break;
      case 'PageDown': if (year < 9999) setYear(year + 1); break;
      default: return;
    }
    event.preventDefault();
    if (next < 0 && year > 1) { setYear(year - 1); next += 12; }
    if (next > 11 && year < 9999) { setYear(year + 1); next -= 12; }
    setFocusedMonth(Math.max(0, Math.min(11, next)));
  };
  const selected = readMonth(value);
  const now = new Date();

  return (
    <div className={className}>
      <div className="relative">
        <input
          ref={inputRef}
          id={id || generatedId}
          type="text"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          disabled={disabled}
          value={inputValue}
          onChange={(event) => {
            const text = event.target.value;
            setInputValue(text);
            if (!text) { onChange(''); return; }
            const match = /^(\S+)\s+(\d{4})$/.exec(text.trim());
            if (!match) return;
            const month = months.findIndex((name) => name.toLowerCase().startsWith(match[1].toLowerCase().replace(/\.$/, '')));
            const nextYear = Number(match[2]);
            if (month >= 0 && nextYear >= 2000 && nextYear <= 2100) {
              onChange(`${nextYear}-${String(month + 1).padStart(2, '0')}`);
            }
          }}
          onBlur={() => setInputValue(displayMonth(value))}
          onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); openPicker(); } }}
          placeholder="Месяц Год"
          className="input w-full min-w-0 pl-12 pr-12"
        />
        <button type="button" disabled={disabled} aria-label={`Выбрать: ${label}`} aria-haspopup="dialog" aria-expanded={isOpen} onClick={openPicker} className={`absolute left-0 top-1/2 -translate-y-1/2 ${controlClass}`}>
          <span aria-hidden="true"><BootstrapIcon name="calendar3" size={18} /></span>
        </button>
        {inputValue && (
          <button type="button" disabled={disabled} aria-label={`Очистить: ${label}`} onClick={() => { setInputValue(''); onChange(''); inputRef.current?.focus(); }} className={`absolute right-0 top-1/2 -translate-y-1/2 ${controlClass}`}>
            <span aria-hidden="true"><BootstrapIcon name="x-lg" size={14} /></span>
          </button>
        )}
      </div>
      <Modal
        isOpen={isOpen && !disabled}
        title={`Выберите: ${label}`}
        onClose={() => setIsOpen(false)}
        initialFocusRef={monthRef}
        className="max-w-sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => setIsOpen(false)}>Отмена</button>
            <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => selectMonth(now.getMonth(), now.getFullYear())}>В этом месяце</button>
          </div>
        }
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <button type="button" disabled={year <= 1} aria-label="Предыдущий год" className={controlClass} onClick={() => setYear(year - 1)}>
            <span aria-hidden="true"><BootstrapIcon name="chevron-left" size={18} /></span>
          </button>
          <div className="font-semibold" aria-live="polite">{year}</div>
          <button type="button" disabled={year >= 9999} aria-label="Следующий год" className={controlClass} onClick={() => setYear(year + 1)}>
            <span aria-hidden="true"><BootstrapIcon name="chevron-right" size={18} /></span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Месяцы">
          {months.map((month, index) => {
            const isSelected = selected?.year === year && selected.month === index;
            const current = year === now.getFullYear() && index === now.getMonth();
            return (
              <button
                key={month}
                ref={focusedMonth === index ? monthRef : undefined}
                type="button"
                data-picker-cell=""
                tabIndex={focusedMonth === index ? 0 : -1}
                aria-label={`${month} ${year}`}
                aria-pressed={isSelected}
                aria-current={current ? 'date' : undefined}
                onClick={() => selectMonth(index)}
                onKeyDown={(event) => onMonthKeyDown(event, index)}
                className={`min-h-[44px] rounded-xl px-2 py-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${isSelected ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--surface-secondary)]'} ${current && !isSelected ? 'font-semibold text-[var(--accent)]' : ''}`}
              >
                {month}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-[var(--text-secondary)]">Стрелки — выбор месяца, Page Up / Page Down — год.</p>
      </Modal>
    </div>
  );
};
