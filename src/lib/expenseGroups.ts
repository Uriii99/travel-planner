import { isOutsideTrip } from './tripRange';
import type { Expense, Trip } from '../types/trip';

/**
 * Every expense is in exactly one group (owner-approved mockup expense-groups.html §1),
 * checked in this order:
 *  1. fixed — settled ahead: logged from a booking, or ticked "Khoản cố định";
 *  2. outside — not fixed, dated before the trip starts or after it ends;
 *  3. variable ("Phát sinh") — everything else: spending on the trip's own days.
 * By the entry's own date (the payment), not its spread parts. "Phát sinh mỗi ngày" counts
 * the variable group only; the three always add up to "Đã chi".
 */
export type ExpenseGroup = 'fixed' | 'variable' | 'outside';

export const EXPENSE_GROUPS: ExpenseGroup[] = ['fixed', 'variable', 'outside'];

export const EXPENSE_GROUP_LABEL: Record<ExpenseGroup, string> = {
  fixed: 'Cố định',
  variable: 'Phát sinh',
  outside: 'Ngoài kế hoạch',
};

/** The stored flag wins; an entry without one is fixed while it is linked to a booking
 *  (entries logged before the flag existed). */
export const isFixed = (e: Pick<Expense, 'fixed' | 'bookingId'>): boolean =>
  e.fixed ?? e.bookingId !== undefined;

type Range = Pick<Trip, 'startDate' | 'endDate'>;

export const expenseGroup = (e: Expense, trip: Range): ExpenseGroup =>
  isFixed(e) ? 'fixed' : isOutsideTrip(trip, e.date) ? 'outside' : 'variable';

export type GroupTotals = Record<ExpenseGroup, number> & {
  /** The outside group split: dated before the trip / after it. */
  outsideBefore: number;
  outsideAfter: number;
};

export function groupTotals(expenses: Expense[], trip: Range): GroupTotals {
  const out: GroupTotals = { fixed: 0, variable: 0, outside: 0, outsideBefore: 0, outsideAfter: 0 };
  for (const e of expenses) {
    const g = expenseGroup(e, trip);
    out[g] += e.amount;
    if (g === 'outside') {
      if (e.date < trip.startDate) out.outsideBefore += e.amount;
      else out.outsideAfter += e.amount;
    }
  }
  return out;
}
