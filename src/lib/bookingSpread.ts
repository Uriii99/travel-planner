import { addDays, daysBetween } from './dates';
import { LIMITS } from '../types/limits';
import type { Booking, BookingType, Expense, ExpenseCategory } from '../types/trip';

/**
 * A booking's cost as an expense, and that expense spread over the days it pays for
 * (owner-approved mockup booking-rental-split.html). The entry stays ONE payment; only the
 * report and "Hôm nay" read it day by day.
 */

/** Expense category a booking's cost is filed under ("Ghi chi"). */
export const BOOKING_EXPENSE_CATEGORY: Record<BookingType, ExpenseCategory> = {
  flight: 'transport',
  train: 'transport',
  bus: 'transport',
  hotel: 'stay',
  rental: 'transport',
  other: 'other',
};

/** A hotel/rental counts nights/days of use; everything else is a one-day cost. */
export const isStayLike = (type: string): type is 'hotel' | 'rental' =>
  type === 'hotel' || type === 'rental';

/**
 * Days a booking's cost covers — hotel: nights (check-in day up to the night before
 * check-out, 15→18 = 3); rental: days of use, both ends counted (15→17 = 3). undefined =
 * one day (rides, no end date, a single night). Capped like a trip (LIMITS.spreadDays).
 */
export function bookingSpreadDays(b: Pick<Booking, 'type' | 'start' | 'end'>): number | undefined {
  if (!b.end || !isStayLike(b.type)) return undefined;
  const days =
    daysBetween(b.start.slice(0, 10), b.end.slice(0, 10)) + (b.type === 'rental' ? 1 : 0);
  return days >= 2 ? Math.min(days, LIMITS.spreadDays) : undefined;
}

/** The fields an expense logged from this booking carries — and keeps in step with it. */
export function bookingExpenseFields(b: Booking) {
  return {
    date: b.start.slice(0, 10),
    amount: b.cost ?? 0,
    category: BOOKING_EXPENSE_CATEGORY[b.type] ?? 'other',
    spreadDays: bookingSpreadDays(b),
  };
}

export type BookingExpenseFields = ReturnType<typeof bookingExpenseFields>;

/**
 * Whether a linked entry's field still follows its booking — i.e. was not set by hand: it
 * still holds the value the booking gave it (`was`). A missing spread counts as following:
 * entries logged before spreading existed have none (review PR #64).
 */
export const followsBooking = (
  e: Expense,
  was: BookingExpenseFields,
  k: keyof BookingExpenseFields,
) => e[k] === was[k] || (k === 'spreadDays' && e.spreadDays === undefined);

/**
 * One expense as its daily parts: amount ÷ N in whole đồng, the remainder on the last day
 * (1.000.000 ÷ 3 = 333.333 + 333.333 + 333.334), so the parts always add up exactly.
 */
export function spreadExpense(e: Expense): Expense[] {
  const n = e.spreadDays ?? 1;
  if (n < 2) return [e];
  const part = Math.floor(e.amount / n);
  return Array.from({ length: n }, (_, i) => ({
    ...e,
    date: addDays(e.date, i),
    amount: i === n - 1 ? e.amount - part * (n - 1) : part,
  }));
}

/** Every expense as daily parts — what per-day numbers (average, "Hôm nay") are read from. */
export const spreadAll = (expenses: Expense[]): Expense[] => expenses.flatMap(spreadExpense);
