import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format,
  isSameDay, isSameMonth, isToday, isValid, parse, startOfMonth, startOfWeek,
} from 'date-fns';
import { ru } from 'date-fns/locale';
import { BootstrapIcon } from './BootstrapIcon';
import { Modal } from './ui/Modal';

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  id?: string;
  label?: string;
  disabled?: boolean;
}

const weekDays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const controlClass = 'flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-50';

function readDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = parse(value, 'yyyy-MM-dd', new Date());
  return isValid(date) ? date : null;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value, onChange, className = '', placeholder = 'дд.мм.гггг', id, label = 'Дата', disabled = false,
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(readDate(value) || new Date()));
  const [focusedDate, setFocusedDate] = useState(() => readDate(value) || new Date());
  const [inputValue, setInputValue] = useState(() => {
    const date = readDate(value);
    return date ? format(date, 'dd.MM.yyyy') : '';
  });
  const dayRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const date = readDate(value);
    setInputValue(date ? format(date, 'dd.MM.yyyy') : '');
    if (date) {
      setCurrentMonth(startOfMonth(date));
      setFocusedDate(date);
    }
  }, [value]);

  useEffect(() => {
    if (isOpen && (document.activeElement === document.body || document.activeElement?.hasAttribute('data-picker-cell'))) {
      dayRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, focusedDate]);

  const openCalendar = () => {
    if (disabled) return;
    const date = readDate(value) || new Date();
    setCurrentMonth(startOfMonth(date));
    setFocusedDate(date);
    setIsOpen(true);
  };
  const selectDate = (date: Date) => {
    onChange(format(date, 'yyyy-MM-dd'));
    setInputValue(format(date, 'dd.MM.yyyy'));
    setIsOpen(false);
  };
  const moveFocus = (date: Date) => {
    setFocusedDate(date);
    setCurrentMonth(startOfMonth(date));
  };
  const onDayKeyDown = (event: KeyboardEvent<HTMLButtonElement>, day: Date) => {
    let next: Date;
    switch (event.key) {
      case 'ArrowLeft': next = addDays(day, -1); break;
      case 'ArrowRight': next = addDays(day, 1); break;
      case 'ArrowUp': next = addDays(day, -7); break;
      case 'ArrowDown': next = addDays(day, 7); break;
      case 'Home': next = startOfWeek(day, { weekStartsOn: 1 }); break;
      case 'End': next = endOfWeek(day, { weekStartsOn: 1 }); break;
      case 'PageUp': next = addMonths(day, event.shiftKey ? -12 : -1); break;
      case 'PageDown': next = addMonths(day, event.shiftKey ? 12 : 1); break;
      default: return;
    }
    event.preventDefault();
    moveFocus(next);
  };
  const selectedDate = readDate(value);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 }),
  });

  return (
    <div className={className}>
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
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
            if (!text) { onChange(''); return; }
            // Numeric mobile keyboards cannot enter separators; also accept ddMMyyyy.
            if (!/^\d{8}$/.test(text) && !/^\d{2}[./]\d{2}[./]\d{4}$/.test(text)) return;
            const date = parse(text.replace(/\//g, '.'), /^\d{8}$/.test(text) ? 'ddMMyyyy' : 'dd.MM.yyyy', new Date());
            if (isValid(date) && date.getFullYear() >= 2000 && date.getFullYear() <= 2100) onChange(format(date, 'yyyy-MM-dd'));
          }}
          onBlur={() => {
            const date = readDate(value);
            setInputValue(date ? format(date, 'dd.MM.yyyy') : '');
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') { event.preventDefault(); openCalendar(); }
          }}
          placeholder={placeholder}
          className="input w-full pl-12 pr-12"
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`Открыть календарь: ${label}`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={openCalendar}
          className={`absolute left-0 top-1/2 -translate-y-1/2 ${controlClass}`}
        >
          <span aria-hidden="true"><BootstrapIcon name="calendar3" size={18} /></span>
        </button>
        {inputValue && (
          <button
            type="button"
            disabled={disabled}
            aria-label={`Очистить: ${label}`}
            onClick={() => { setInputValue(''); onChange(''); inputRef.current?.focus(); }}
            className={`absolute right-0 top-1/2 -translate-y-1/2 ${controlClass}`}
          >
            <span aria-hidden="true"><BootstrapIcon name="x-lg" size={14} /></span>
          </button>
        )}
      </div>
      <Modal
        isOpen={isOpen && !disabled}
        onClose={() => setIsOpen(false)}
        title={`Выберите дату: ${label}`}
        className="max-w-sm"
        initialFocusRef={dayRef}
        footer={
          <div className="flex items-center justify-between gap-3">
            <button type="button" className="btn btn-secondary min-h-[44px]" onClick={() => setIsOpen(false)}>Отмена</button>
            <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => selectDate(new Date())}>Сегодня</button>
          </div>
        }
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <button type="button" aria-label="Предыдущий месяц" className={controlClass} onClick={() => moveFocus(addMonths(focusedDate, -1))}>
            <span aria-hidden="true"><BootstrapIcon name="chevron-left" size={18} /></span>
          </button>
          <div className="font-semibold capitalize" aria-live="polite">{format(currentMonth, 'LLLL yyyy', { locale: ru })}</div>
          <button type="button" aria-label="Следующий месяц" className={controlClass} onClick={() => moveFocus(addMonths(focusedDate, 1))}>
            <span aria-hidden="true"><BootstrapIcon name="chevron-right" size={18} /></span>
          </button>
        </div>
        <div className="mb-1 grid grid-cols-7 text-center text-xs text-[var(--text-secondary)]" aria-hidden="true">
          {weekDays.map((day) => <span key={day} className="py-2">{day}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1" role="group" aria-label="Дни месяца">
          {days.map((day) => {
            const selected = Boolean(selectedDate && isSameDay(day, selectedDate));
            const focused = isSameDay(day, focusedDate);
            return (
              <button
                key={format(day, 'yyyy-MM-dd')}
                ref={focused ? dayRef : undefined}
                type="button"
                data-picker-cell=""
                tabIndex={focused ? 0 : -1}
                aria-label={format(day, 'd MMMM yyyy', { locale: ru })}
                aria-pressed={selected}
                aria-current={isToday(day) ? 'date' : undefined}
                onClick={() => selectDate(day)}
                onKeyDown={(event) => onDayKeyDown(event, day)}
                className={`h-11 rounded-xl text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${selected ? 'bg-[var(--accent)] text-white' : 'hover:bg-[var(--surface-secondary)]'} ${!selected && !isSameMonth(day, currentMonth) ? 'text-[var(--text-secondary)]' : ''} ${isToday(day) && !selected ? 'font-bold text-[var(--accent)]' : ''}`}
              >
                {format(day, 'd')}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">Стрелки — выбор дня, Page Up / Page Down — месяц, Enter — подтвердить.</p>
      </Modal>
    </div>
  );
};
