import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { BootstrapIcon } from './BootstrapIcon';
import { Modal } from './ui/Modal';

interface YearPickerProps {
  value: number;
  onChange: (year: number) => void;
  className?: string;
  minYear?: number;
  maxYear?: number;
  id?: string;
  label?: string;
  disabled?: boolean;
}

const controlClass = 'flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-50';

export const YearPicker: React.FC<YearPickerProps> = ({
  value, onChange, className = '', minYear = 2020, maxYear = 2030, id, label = 'Год', disabled = false,
}) => {
  const generatedId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState(String(value));
  const [focusedYear, setFocusedYear] = useState(() => Math.max(minYear, Math.min(maxYear, value)));
  const yearRef = useRef<HTMLButtonElement>(null);
  const clamp = (year: number) => Math.max(minYear, Math.min(maxYear, year));

  useEffect(() => {
    setInputValue(String(value));
    setFocusedYear(Math.max(minYear, Math.min(maxYear, value)));
  }, [value, minYear, maxYear]);
  useEffect(() => {
    if (isOpen && (document.activeElement === document.body || document.activeElement?.hasAttribute('data-picker-cell'))) {
      yearRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, focusedYear]);

  const openPicker = () => {
    if (disabled) return;
    setFocusedYear(clamp(value));
    setIsOpen(true);
  };
  const selectYear = (year: number) => {
    if (year < minYear || year > maxYear) return;
    onChange(year);
    setInputValue(String(year));
    setIsOpen(false);
  };
  const startYear = minYear + Math.floor((focusedYear - minYear) / 12) * 12;
  const endYear = Math.min(maxYear, startYear + 11);
  const years = Array.from({ length: Math.max(0, endYear - startYear + 1) }, (_, index) => startYear + index);
  const currentYear = new Date().getFullYear();
  const canReset = currentYear >= minYear && currentYear <= maxYear;
  const onYearKeyDown = (event: KeyboardEvent<HTMLButtonElement>, year: number) => {
    let next = year;
    switch (event.key) {
      case 'ArrowLeft': next--; break;
      case 'ArrowRight': next++; break;
      case 'ArrowUp': next -= 3; break;
      case 'ArrowDown': next += 3; break;
      case 'Home': next = startYear; break;
      case 'End': next = endYear; break;
      case 'PageUp': next -= 12; break;
      case 'PageDown': next += 12; break;
      default: return;
    }
    event.preventDefault();
    setFocusedYear(clamp(next));
  };

  return (
    <div className={className}>
      <div className="relative">
        <input
          id={id || generatedId}
          type="text"
          inputMode="numeric"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          disabled={disabled}
          value={inputValue}
          onChange={(event) => {
            const text = event.target.value;
            setInputValue(text);
            const year = Number(text);
            if (/^\d+$/.test(text) && Number.isSafeInteger(year) && year >= minYear && year <= maxYear) onChange(year);
          }}
          onBlur={() => setInputValue(String(value))}
          onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); openPicker(); } }}
          placeholder="Год"
          className="input w-full min-w-0 pl-12 pr-12"
        />
        <button type="button" disabled={disabled} aria-label={`Выбрать: ${label}`} aria-haspopup="dialog" aria-expanded={isOpen} onClick={openPicker} className={`absolute left-0 top-1/2 -translate-y-1/2 ${controlClass}`}>
          <span aria-hidden="true"><BootstrapIcon name="calendar3" size={18} /></span>
        </button>
        <button type="button" disabled={disabled || !canReset} aria-label="Установить текущий год" onClick={() => selectYear(currentYear)} className={`absolute right-0 top-1/2 -translate-y-1/2 ${controlClass}`}>
          <span aria-hidden="true"><BootstrapIcon name="arrow-counterclockwise" size={16} /></span>
        </button>
      </div>
      <Modal
        isOpen={isOpen && !disabled}
        title={`Выберите: ${label}`}
        onClose={() => setIsOpen(false)}
        initialFocusRef={yearRef}
        className="max-w-sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => setIsOpen(false)}>Отмена</button>
            <button type="button" className="btn btn-primary min-h-[44px]" disabled={!canReset} onClick={() => selectYear(currentYear)}>Текущий год</button>
          </div>
        }
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <button type="button" disabled={startYear <= minYear} aria-label="Предыдущие годы" className={controlClass} onClick={() => setFocusedYear(clamp(focusedYear - 12))}>
            <span aria-hidden="true"><BootstrapIcon name="chevron-left" size={18} /></span>
          </button>
          <div className="font-semibold" aria-live="polite">{startYear} — {endYear}</div>
          <button type="button" disabled={endYear >= maxYear} aria-label="Следующие годы" className={controlClass} onClick={() => setFocusedYear(clamp(focusedYear + 12))}>
            <span aria-hidden="true"><BootstrapIcon name="chevron-right" size={18} /></span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Годы">
          {years.map((year) => (
            <button
              key={year}
              ref={focusedYear === year ? yearRef : undefined}
              type="button"
              data-picker-cell=""
              tabIndex={focusedYear === year ? 0 : -1}
              aria-pressed={year === value}
              aria-current={year === currentYear ? 'date' : undefined}
              onClick={() => selectYear(year)}
              onKeyDown={(event) => onYearKeyDown(event, year)}
              className={`min-h-[44px] rounded-xl px-3 py-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${year === value ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--surface-secondary)]'} ${year === currentYear && year !== value ? 'font-semibold text-[var(--accent)]' : ''}`}
            >
              {year}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xs text-[var(--text-secondary)]">Стрелки — выбор года, Page Up / Page Down — предыдущие / следующие 12 лет.</p>
      </Modal>
    </div>
  );
};
