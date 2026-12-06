import { format } from 'date-fns';
import { ObligationBlock, ObligationPayment } from '../types';

export interface ScheduleInput {
  start_date?: string;
  due_day?: number;
  monthly?: number;
  total?: number;
  rate?: number;
  maxCount?: number;
}

/** Потолок длины графика: аннуитет на 25+ лет укладывается в 600 месяцев (B7). */
export const MAX_SCHEDULE_COUNT = 600;

/**
 * Хронологический порядок строк графика (B9): по дате возрастанию,
 * строки без даты — в конец, при равенстве дат — по номеру n.
 * Используется только для отображения; расчёты идут по своим правилам.
 */
export function compareScheduleRows(a: ObligationPayment, b: ObligationPayment): number {
  const da = a.date || '';
  const db = b.date || '';
  if (!da && !db) return a.n - b.n;
  if (!da) return 1;
  if (!db) return -1;
  if (da !== db) return da < db ? -1 : 1;
  return a.n - b.n;
}

export function dueDateForMonth(year: number, month: number, dueDay: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  const day = Math.min(dueDay, lastDay);
  const due = new Date(year, month - 1, day);
  const weekday = due.getDay(); // 0=Sun..6=Sat
  if (weekday === 6) due.setDate(due.getDate() + 2);
  if (weekday === 0) due.setDate(due.getDate() + 1);
  return format(due, 'yyyy-MM-dd');
}

/** Количество месяцев аннуитета; 0 если аннуитет невозможен (платёж не покрывает проценты). */
function annuityMonths(total: number, monthly: number, rate: number): number {
  if (!rate || rate <= 0 || total <= 0 || monthly <= 0) return 0;
  const r = rate / 1200;
  if (monthly <= total * r) return 0;
  return Math.ceil(Math.log(monthly / (monthly - total * r)) / Math.log(1 + r));
}

export function estimatePaymentCount(
  total: number,
  monthly: number,
  rate = 0,
  maxCount = MAX_SCHEDULE_COUNT
): number {
  if (!monthly || monthly <= 0 || !total || total <= 0) return 20;
  const months = annuityMonths(total, monthly, rate);
  if (months > 0) return Math.min(maxCount, months);
  return Math.min(maxCount, Math.max(1, Math.ceil(total / monthly)));
}

/** График платежей по дате начала, дню платежа и сумме (логика как на backend). */
export function generatePaymentSchedule(input: ScheduleInput): ObligationPayment[] {
  const {
    start_date,
    due_day = 15,
    monthly = 0,
    total = 0,
    rate = 0,
    maxCount = MAX_SCHEDULE_COUNT,
  } = input;

  if (!start_date || monthly <= 0) {
    return Array.from({ length: 20 }, (_, i) => ({
      n: i + 1,
      ok: false,
      amount: 0,
      note: '',
    }));
  }

  // Аннуитет (B7): платёж включает проценты и тело, последний платёж — точный остаток.
  const months = annuityMonths(total, monthly, rate);
  if (months > 0) {
    const r = rate / 1200;
    const count = Math.min(maxCount, Math.max(1, months));
    let y = new Date(start_date).getFullYear();
    let m = new Date(start_date).getMonth() + 2; // первый платёж — следующий месяц
    if (m > 12) {
      y += 1;
      m -= 12;
    }
    const payments: ObligationPayment[] = [];
    let balance = total;
    for (let i = 1; i <= count && balance > 0.005; i++) {
      const interest = balance * r;
      let pay = monthly;
      if (balance + interest <= monthly) pay = balance + interest; // последний платёж
      payments.push({
        n: i,
        ok: false,
        date: dueDateForMonth(y, m, due_day),
        amount: Math.round(pay * 100) / 100,
        note: '',
      });
      balance = balance + interest - pay;
      m += 1;
      if (m > 12) {
        y += 1;
        m = 1;
      }
    }
    if (payments.length > 0) return payments;
  }

  // Линейный фолбэк (без ставки): суммы = monthly, последний — остаток.
  const count = Math.min(maxCount, Math.max(1, Math.ceil(total / monthly)));
  let y = new Date(start_date).getFullYear();
  let m = new Date(start_date).getMonth() + 2; // первый платёж — следующий месяц
  if (m > 12) {
    y += 1;
    m -= 12;
  }

  const payments: ObligationPayment[] = [];
  for (let i = 1; i <= count; i++) {
    let amount = monthly;
    if (i === count && total > 0) {
      const remainder = total - monthly * (count - 1);
      if (remainder > 0 && remainder <= monthly) amount = remainder;
    }
    payments.push({
      n: i,
      ok: false,
      date: dueDateForMonth(y, m, due_day),
      amount,
      note: '',
    });
    m += 1;
    if (m > 12) {
      y += 1;
      m = 1;
    }
  }
  return payments;
}

/** Аннуитетный платёж под остаток и срок (обратная формула срока аннуитета). */
export function annuityPayment(balance: number, months: number, rate: number): number {
  if (months <= 0 || balance <= 0) return 0;
  if (!rate || rate <= 0) return balance / months;
  const r = rate / 1200;
  return (balance * r) / (1 - Math.pow(1 + r, -months));
}

/**
 * Пересчёт будущего графика после досрочного погашения (B10).
 * Оплаченные строки сохраняются как есть; неоплаченные перегенерируются
 * от остатка (`block.remaining`) по ближайшему платёжу:
 * - 'term' — платёж прежний, срок сокращается;
 * - 'payment' — число платежей прежнее (срок тот же), платёж уменьшается.
 * Если неоплаченных строк или остатка нет — возвращает входной список копией.
 */
export function recalculateSchedule(
  block: ObligationBlock,
  mode: 'term' | 'payment'
): ObligationPayment[] {
  const payments = block.payments || [];
  const paid = payments.filter((p) => p.ok);
  const unpaid = payments.filter((p) => !p.ok && (p.date || (p.amount ?? 0) > 0));
  const copy = () => payments.map((p) => ({ ...p }));
  if (!unpaid.length) return copy();
  const balance = block.remaining ?? 0;
  if (balance <= 0) return copy();

  // Якорь — первый неоплаченный платёж по дате; генератор стартует со
  // следующего месяца после start_date, поэтому берём месяц перед якорем.
  const anchor = [...unpaid].sort(compareScheduleRows)[0].date!;
  const a = new Date(anchor);
  let ay = a.getFullYear();
  let am = a.getMonth() + 1 - 1;
  if (am < 1) {
    am = 12;
    ay -= 1;
  }
  const startDate = `${ay}-${String(am).padStart(2, '0')}-01`;
  const rate = block.rate ?? 0;

  const generated =
    mode === 'payment'
      ? generatePaymentSchedule({
          start_date: startDate,
          due_day: block.due_day,
          monthly: annuityPayment(balance, unpaid.length, rate),
          total: balance,
          rate,
        })
      : generatePaymentSchedule({
          start_date: startDate,
          due_day: block.due_day,
          monthly: block.monthly,
          total: balance,
          rate,
        });

  const maxN = payments.reduce((mx, p) => Math.max(mx, p.n), 0);
  const future = generated.map((p, i) => ({ ...p, n: maxN + 1 + i, ok: false, note: '' }));
  return [...paid.map((p) => ({ ...p })), ...future].sort(compareScheduleRows);
}

export function scheduleNeedsFill(payments: ObligationPayment[]): boolean {
  if (!payments.length) return true;
  const filled = payments.filter((p) => p.date && (p.amount ?? 0) > 0);
  return filled.length < Math.min(3, payments.length);
}

export function findNextUnpaid(payments: ObligationPayment[]): ObligationPayment | undefined {
  return [...payments]
    .filter((p) => !p.ok)
    .sort((a, b) => {
      if (a.date && b.date) return new Date(a.date).getTime() - new Date(b.date).getTime();
      if (a.date) return -1;
      if (b.date) return 1;
      return a.n - b.n;
    })[0];
}

/**
 * Автозаполнение графика (B8): НЕ затирает существующие строки.
 * 1. Пустым строкам подставляет даты/суммы из сгенерированного графика (по порядку).
 * 2. Добавляет отсутствующие будущие месяцы, которых нет в графике (сверка по дате).
 * Ручные строки (досрочные погашения, изменённые суммы/даты), их id, ok и note
 * сохраняются как есть.
 */
export function applyScheduleToBlock(block: ObligationBlock): ObligationPayment[] {
  const generated = generatePaymentSchedule({
    start_date: block.start_date,
    due_day: block.due_day,
    monthly: block.monthly,
    total: block.total,
    rate: block.rate,
  });

  const existing = block.payments || [];
  if (existing.length === 0) return generated;

  const result: ObligationPayment[] = existing.map((p) => ({ ...p }));

  // 1) Заполняем пустые строки (нет даты и суммы) из сгенерированного графика
  let gi = 0;
  for (const row of result) {
    const isEmpty = !row.date && (row.amount ?? 0) <= 0;
    if (isEmpty && gi < generated.length) {
      row.date = generated[gi].date;
      row.amount = generated[gi].amount;
      gi += 1;
    }
  }

  // 2) Добавляем месяцы, которых ещё нет в графике (сверка по дате, не по индексу)
  const existingDates = new Set(result.map((p) => p.date).filter(Boolean));
  let maxN = result.reduce((mx, p) => Math.max(mx, p.n), 0);
  for (const g of generated) {
    if (!g.date || existingDates.has(g.date)) continue;
    maxN += 1;
    result.push({ n: maxN, ok: false, date: g.date, amount: g.amount, note: '' });
  }

  return result.sort((a, b) => a.n - b.n);
}

export function countPaid(payments: ObligationPayment[]): number {
  return payments.filter((p) => p.ok).length;
}

/** Убирает хвост пустых строк (старые блоки с 20 нулевыми платежами). */
export function trimTrailingEmptyPayments(payments: ObligationPayment[]): ObligationPayment[] {
  let end = payments.length;
  while (end > 0) {
    const p = payments[end - 1];
    if (p.ok || p.date || (p.amount ?? 0) > 0) break;
    end -= 1;
  }
  return payments.slice(0, end);
}

export function formatPaymentAmount(amount: number | undefined): string {
  return (amount || 0).toLocaleString('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  });
}
