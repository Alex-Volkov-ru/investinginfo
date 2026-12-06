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

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Остаток после оплаченных платежей — клиентское зеркалирование backend
 * `_calc_metrics_exact`: ACT/365 между событиями, платёж сначала гасит
 * проценты, остаток — тело. Нужен, чтобы пересчитать график до сохранения
 * (например, сразу после добавления строки досрочного погашения), пока
 * `block.remaining` со сервера ещё не обновлён.
 */
export function simulatePaidBalance(
  block: ObligationBlock,
  payments?: ObligationPayment[]
): number {
  const total = Number(block.total || 0);
  if (total <= 0) return 0;
  const rateYear = Number(block.rate || 0) / 100;
  const list = (payments ?? block.payments ?? [])
    .filter((p) => p.ok && p.date && Number(p.amount || 0) > 0)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date! < b.date! ? -1 : 1;
      return a.n - b.n;
    });
  if (!list.length) return total;

  let balance = total;
  let prev = block.start_date || list[0].date!;
  for (const p of list) {
    const days = Math.max(
      0,
      Math.round((new Date(p.date!).getTime() - new Date(prev).getTime()) / 86400000)
    );
    const interest = round2((balance * rateYear * days) / 365);
    const amt = round2(Number(p.amount || 0));
    const interestPart = Math.min(amt, interest);
    let principal = round2(amt - interestPart);
    if (principal > balance) principal = balance;
    balance = round2(balance - principal);
    prev = p.date!;
  }
  return balance;
}

export interface EarlyRepaymentOptions {
  /** Дата досрочного погашения, yyyy-MM-dd. */
  date: string;
  /** Сумма досрочного погашения. */
  amount: number;
  /** 'term' — платёж прежний, срок сокращается; 'payment' — срок прежний, платёж меньше. */
  mode: 'term' | 'payment';
  /** Отметить строку как оплаченный платёж (деньги внесены). */
  paid: boolean;
}

/**
 * Досрочное погашение по банковскому сценарию (B10): в график добавляется
 * строка досрочного платежа, а будущие (неоплаченные) строки перегенерируются
 * от нового остатка (оплаченные строки сохраняются целиком):
 * - 'term' — ежемесячный платёж прежний, срок сокращается;
 * - 'payment' — срок прежний (до даты последнего старого неоплаченного
 *   платежа), ежемесячный платёж пересчитывается аннуитетом и уменьшается.
 * Возвращает новый список платежей, отсортированный по датам.
 */
export function applyEarlyRepayment(
  block: ObligationBlock,
  current: ObligationPayment[],
  opts: EarlyRepaymentOptions
): ObligationPayment[] {
  const amount = Number(opts.amount || 0);
  if (!opts.date || amount <= 0) return current.map((p) => ({ ...p }));

  const kept = current.filter((p) => p.ok);
  const unpaid = current.filter((p) => !p.ok && (p.date || (p.amount ?? 0) > 0));
  const maxN = current.reduce((mx, p) => Math.max(mx, p.n), 0);

  // Первый будущий платёж после даты досрочного: из старых неоплаченных строк,
  // иначе ближайший день платежа по due_day после даты досрочного.
  const afterDates = unpaid
    .map((p) => p.date)
    .filter((d): d is string => typeof d === 'string' && d > opts.date)
    .sort();
  let firstFuture = afterDates[0];
  if (!firstFuture) {
    const d = new Date(opts.date);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const dueDay = block.due_day ?? 15;
    const thisMonthDue = dueDateForMonth(y, m, dueDay);
    firstFuture =
      thisMonthDue > opts.date
        ? thisMonthDue
        : dueDateForMonth(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1, dueDay);
  }

  // Генератор стартует со следующего месяца после start_date → берём месяц перед якорем.
  const fd = new Date(firstFuture);
  let sy = fd.getFullYear();
  let sm = fd.getMonth() - 1; // 0-based месяц, предшествующий месяцу якоря
  if (sm < 0) {
    sm = 11;
    sy -= 1;
  }
  const startDate = `${sy}-${String(sm + 1).padStart(2, '0')}-01`;

  const earlyRow: ObligationPayment = {
    n: maxN + 1,
    ok: opts.paid,
    date: opts.date,
    amount,
    note: 'Досрочное погашение',
  };
  const interim: ObligationBlock = {
    ...block,
    payments: [...kept, earlyRow],
  };
  const balance = simulatePaidBalance(interim);
  const rate = block.rate ?? 0;

  // Для 'payment' срок = число месяцев от первого будущего платежа до даты
  // последнего старого неоплаченного платежа (включительно).
  let months = 0;
  if (opts.mode === 'payment' && unpaid.length) {
    const lastDate = unpaid
      .map((p) => p.date)
      .filter(Boolean)
      .sort()
      .pop()!;
    const ld = new Date(lastDate);
    months = (ld.getFullYear() - fd.getFullYear()) * 12 + (ld.getMonth() - fd.getMonth()) + 1;
  }

  const generated =
    balance > 0 && opts.mode === 'payment' && months > 0
      ? generatePaymentSchedule({
          start_date: startDate,
          due_day: block.due_day,
          monthly: annuityPayment(balance, months, rate),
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

  const future = generated.map((p, i) => ({ ...p, n: maxN + 2 + i, ok: false, note: '' }));
  return [...kept.map((p) => ({ ...p })), earlyRow, ...future].sort(compareScheduleRows);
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
