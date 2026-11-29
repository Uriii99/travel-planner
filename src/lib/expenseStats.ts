import type { Booking, Expense, ExpenseCategory, PaymentMethod, Trip } from '../types/trip';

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

export type BudgetStats = {
  total: number;
  remaining: number | null; // null when no budget set
  percent: number | null; // 0..100+, null when no budget
  avgPerDay: number; // over days elapsed or the full trip length, whichever is smaller
  largest: Expense | null;
};

export function budgetStats(
  expenses: Expense[],
  budget: number | undefined,
  tripDays: number,
  daysElapsed: number,
): BudgetStats {
  const total = totalSpent(expenses);
  const days = Math.max(1, Math.min(tripDays, Math.max(1, daysElapsed)));
  const largest = expenses.length
    ? expenses.reduce((max, e) => (e.amount > max.amount ? e : max), expenses[0]!)
    : null;
  return {
    total,
    remaining: budget !== undefined ? budget - total : null,
    percent: budget ? Math.round((total / budget) * 100) : null,
    avgPerDay: Math.round(total / days),
    largest,
  };
}

/** Planned spend: sum of activity plannedCost + booking cost, per category-ish buckets and total. */
export function plannedTotal(trip: Trip): { activities: number; bookings: number; total: number } {
  const activities = sum(trip.days.flatMap((d) => d.activities.map((a) => a.plannedCost ?? 0)));
  const bookings = sum((trip.bookings as Booking[]).map((b) => b.cost ?? 0));
  return { activities, bookings, total: activities + bookings };
}

/** Planned vs actual per day: plannedCost of that day's activities + booking costs starting
 * that day vs expenses of that date. Days without any data on one side still appear. */
export function plannedVsActualByDay(
  trip: Trip,
): { date: string; planned: number; actual: number }[] {
  const dates = new Set<string>();
  for (const d of trip.days) dates.add(d.date);
  for (const e of trip.expenses) dates.add(e.date);
  const plannedMap = new Map<string, number>();
  for (const d of trip.days)
    plannedMap.set(d.date, sum(d.activities.map((a) => a.plannedCost ?? 0)));
  for (const b of trip.bookings) {
    const date = b.start.slice(0, 10);
    plannedMap.set(date, (plannedMap.get(date) ?? 0) + (b.cost ?? 0));
  }
  const actualMap = new Map<string, number>();
  for (const e of trip.expenses) actualMap.set(e.date, (actualMap.get(e.date) ?? 0) + e.amount);
  return [...dates].sort().map((date) => ({
    date,
    planned: plannedMap.get(date) ?? 0,
    actual: actualMap.get(date) ?? 0,
  }));
}

/** Activity category → expense category mapping (shared with the prefill logic — one place). */
const ACT_TO_EXP: Record<string, ExpenseCategory> = {
  food: 'food',
  move: 'transport',
  stay: 'stay',
  sight: 'ticket',
  shopping: 'shopping',
  other: 'other',
};

/** Planned vs actual per category: activities mapped through ACT_TO_EXP, bookings into their
 * natural bucket (transport for xe/tàu/máy bay, stay for hotel), expenses as recorded. */
export function plannedVsActualByCategory(
  trip: Trip,
): { category: ExpenseCategory; planned: number; actual: number }[] {
  const cats: ExpenseCategory[] = ['food', 'transport', 'stay', 'ticket', 'shopping', 'other'];
  const planned = Object.fromEntries(cats.map((c) => [c, 0])) as Record<ExpenseCategory, number>;
  const actual = Object.fromEntries(cats.map((c) => [c, 0])) as Record<ExpenseCategory, number>;
  for (const d of trip.days)
    for (const a of d.activities) planned[ACT_TO_EXP[a.category] ?? 'other'] += a.plannedCost ?? 0;
  for (const b of trip.bookings) {
    const cat: ExpenseCategory =
      b.type === 'hotel' ? 'stay' : b.type === 'other' ? 'other' : 'transport';
    planned[cat] += b.cost ?? 0;
  }
  for (const e of trip.expenses) actual[e.category] += e.amount;
  return cats.map((category) => ({
    category,
    planned: planned[category],
    actual: actual[category],
  }));
}
