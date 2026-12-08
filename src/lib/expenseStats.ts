import { spreadAll } from './bookingSpread';
import { daysBetween } from './dates';
import type { Activity, Expense, ExpenseCategory, PaymentMethod } from '../types/trip';

/** Pure statistics over a trip's expenses/bookings/planned costs — the numbers behind the
 * budget tab and end-of-trip report. Everything integer-VND, everything testable (GĐ4). */

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

export function totalSpent(expenses: Expense[]): number {
  return sum(expenses.map((e) => e.amount));
}

/** Totals per expense category — only categories that actually occur (zero rows are noise). */
export function byCategory(expenses: Expense[]): Partial<Record<ExpenseCategory, number>> {
  const out: Partial<Record<ExpenseCategory, number>> = {};
  for (const e of expenses) out[e.category] = (out[e.category] ?? 0) + e.amount;
  return out;
}

/** Totals per day (YYYY-MM-DD), ascending — missing days simply absent. */
export function byDate(expenses: Expense[]): { date: string; total: number }[] {
  const map = new Map<string, number>();
  for (const e of expenses) map.set(e.date, (map.get(e.date) ?? 0) + e.amount);
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, total]) => ({ date, total }));
}

/** Totals per payment method — answers "cần rút bao nhiêu tiền mặt". */
export function byPaymentMethod(expenses: Expense[]): Record<PaymentMethod, number> {
  const out: Record<PaymentMethod, number> = { cash: 0, transfer: 0, card: 0 };
  for (const e of expenses) out[e.paymentMethod] += e.amount;
  return out;
}

/** Total per category for the given expenses, biggest first; empty categories left out. */
export function categoryTotals(
  expenses: Expense[],
): { category: ExpenseCategory; amount: number }[] {
  const sums = new Map<ExpenseCategory, number>();
  for (const e of expenses) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  return [...sums.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export type DayCategories = {
  date: string;
  total: number;
  categories: { category: ExpenseCategory; amount: number }[];
};

/** Per-day category totals for the report — newest day first, like the expense list. A
 *  spread entry (hotel nights, rental days) counts on each day it pays for. */
export function categoryTotalsByDay(expenses: Expense[]): DayCategories[] {
  const days = new Map<string, Expense[]>();
  for (const e of spreadAll(expenses)) {
    const list = days.get(e.date);
    if (list) list.push(e);
    else days.set(e.date, [e]);
  }
  return [...days.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, items]) => ({
      date,
      total: items.reduce((s, e) => s + e.amount, 0),
      categories: categoryTotals(items),
    }));
}

export type TripPhase = 'before' | 'during' | 'after';

export type BudgetStats = {
  total: number;
  remaining: number | null; // null when no budget set
  percent: number | null; // 0..100+, null when no budget
  phase: TripPhase;
  /** Trip length in days, never below 1 (an end date before the start counts as one day). */
  tripDays: number;
  /** During the trip: which day today is (1..tripDays); 0 before, tripDays after. */
  dayIndex: number;
  /** The average's divisor: trip days that have ENDED before today (after the trip: all). */
  daysDone: number;
  /**
   * During: spend dated before today ÷ daysDone — today never counts, so the number holds
   * still all day (it does not drop at midnight or jump on the day's first entry).
   * After: every expense ÷ tripDays. null when no day has ended yet.
   */
  avgPerDay: number | null;
  /** During: spend dated after today — left out of the average (that day has not come). */
  futureTotal: number;
  /** budget ÷ tripDays, null without a budget. */
  budgetPerDay: number | null;
  /** During: days left including today. */
  daysLeft: number;
  /** During, with budget left: remaining (all spend, future-dated too) ÷ daysLeft. */
  perDayLeft: number | null;
};

/**
 * The report's numbers (spec §5.4, mockup v9). All math in whole đồng; rounding happens
 * only for display. `today` is YYYY-MM-DD in Vietnam time.
 */
export function budgetStats(
  expenses: Expense[],
  budget: number | undefined,
  startDate: string,
  endDate: string,
  today: string,
): BudgetStats {
  const total = totalSpent(expenses);
  const tripDays = Math.max(1, daysBetween(startDate, endDate) + 1);
  const phase: TripPhase = today < startDate ? 'before' : today > endDate ? 'after' : 'during';
  const dayIndex =
    phase === 'before' ? 0 : phase === 'after' ? tripDays : daysBetween(startDate, today) + 1;
  const daysDone = phase === 'during' ? dayIndex - 1 : dayIndex;
  const remaining = budget !== undefined ? budget - total : null;
  const daysLeft = phase === 'during' ? tripDays - dayIndex + 1 : 0;
  let avgPerDay: number | null = null;
  let futureTotal = 0;
  if (phase === 'after') avgPerDay = Math.round(total / tripDays);
  else if (phase === 'during') {
    // Day by day, a spread entry counts on each night / day it pays for (a 3-night stay
    // is not all spent on day 1) — the total is the same either way.
    const parts = spreadAll(expenses);
    futureTotal = totalSpent(parts.filter((e) => e.date > today));
    if (daysDone > 0)
      avgPerDay = Math.round(totalSpent(parts.filter((e) => e.date < today)) / daysDone);
  }
  return {
    total,
    remaining,
    percent: budget ? Math.round((total / budget) * 100) : null,
    phase,
    tripDays,
    dayIndex,
    daysDone,
    avgPerDay,
    futureTotal,
    budgetPerDay: budget ? Math.round(budget / tripDays) : null,
    daysLeft,
    perDayLeft:
      phase === 'during' && remaining !== null && remaining > 0
        ? Math.round(remaining / daysLeft)
        : null,
  };
}

/** Activity category → expense category mapping (shared with the prefill logic — one place). */
const ACT_TO_EXP: Record<Activity['category'], ExpenseCategory> = {
  food: 'food',
  move: 'transport',
  stay: 'stay',
  sight: 'ticket',
  shopping: 'shopping',
  other: 'other',
};

/** Expense category to prefill when logging a cost against an activity. */
export const activityToExpenseCategory = (activity: Pick<Activity, 'category'>): ExpenseCategory =>
  ACT_TO_EXP[activity.category] ?? 'other';

/** The n largest expenses, biggest first (ties: newest first) — the report's "top khoản chi". */
export function topExpenses(expenses: Expense[], n = 5): Expense[] {
  return [...expenses]
    .sort((a, b) => b.amount - a.amount || b.createdAt.localeCompare(a.createdAt))
    .slice(0, n);
}

export type BudgetLevel = 'none' | 'ok' | 'warn' | 'over';

/**
 * Budget bar state per ROADMAP: warn from 80% used, over as soon as spending exceeds the
 * budget. Computed on exact integers — the rounded display percent would call 100.4%
 * "100%" and miss the overrun.
 */
export function budgetLevel(total: number, budget: number | undefined): BudgetLevel {
  if (!budget || budget <= 0) return 'none';
  if (total > budget) return 'over';
  if (total * 5 >= budget * 4) return 'warn';
  return 'ok';
}

export type ExpenseFilter = {
  category?: ExpenseCategory;
  paymentMethod?: PaymentMethod;
  /** Exact day, YYYY-MM-DD. */
  date?: string;
};

/** Expenses matching every set criterion (unset = any). Returns a new array. */
export function filterExpenses(expenses: Expense[], f: ExpenseFilter): Expense[] {
  return expenses.filter(
    (e) =>
      (!f.category || e.category === f.category) &&
      (!f.paymentMethod || e.paymentMethod === f.paymentMethod) &&
      (!f.date || e.date === f.date),
  );
}
