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
 * Days a booking covers, uncapped (0 = no end) — hotel: nights (check-in day up to the night
 * before check-out, 15→18 = 3); rental: with pick-up and return times, started 24-hour blocks
 * (15 08:00 → 17 10:00 = 3, → 17 08:00 = 2; at least 1); without, days of use with both ends
 * counted (15→17 = 3). Shared by the card, the form's cap note and the spread (decision #7).
 */
export function bookingDays(b: Pick<Booking, 'type' | 'start' | 'end'>): number {
  if (!b.end) return 0;
  const days = daysBetween(b.start.slice(0, 10), b.end.slice(0, 10));
  if (b.type !== 'rental') return days;
  if (b.start.length > 10 && b.end.length > 10) {
    // Wall-clock times on both ends: read as UTC so no time zone shifts them.
    const minutes = (Date.parse(`${b.end}Z`) - Date.parse(`${b.start}Z`)) / 60_000;
    if (Number.isFinite(minutes)) return Math.max(1, Math.ceil(minutes / 1440));
  }
  return days + 1;
}

/**
 * Days a booking's cost covers (bookingDays) — undefined = one day (rides, no end date, a
 * single night). Capped like a trip (LIMITS.spreadDays).
 */
export function bookingSpreadDays(b: Pick<Booking, 'type' | 'start' | 'end'>): number | undefined {
  if (!isStayLike(b.type)) return undefined;
  const days = bookingDays(b);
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
 * still holds the value the booking gave it (`was`). A missing spread counts as following
 * only on a legacy entry — logged before spreading existed (review PR #64) and never saved
 * since: "Ghi chi" and the expense form both store `fixed`, so an entry that has the flag
 * and no spread had its split turned off by hand, and keeps that (review PR #70).
 */
export const followsBooking = (
  e: Expense,
  was: BookingExpenseFields,
  k: keyof BookingExpenseFields,
) => e[k] === was[k] || (k === 'spreadDays' && e.spreadDays === undefined && e.fixed === undefined);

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
