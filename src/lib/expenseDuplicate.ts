import { bookingExpenseFields } from './bookingSpread';
import { activityToExpenseCategory } from './expenseStats';
import type { Activity, Booking, Expense, ExpenseCategory, Trip } from '../types/trip';

/**
 * Issue #108: "Khoản ghi trùng?" — a soft check before a NEW expense is saved (edits are
 * never checked). Exact amounts only: no "close enough" that would ask about the wrong
 * money. Two hand-logged entries are never compared — the same coffee every morning is
 * real life (owner decision in useDuplicateConfirm) — only an entry tied to an activity, a
 * booking or an import, where a twin is almost surely the same money logged twice.
 */
export type DuplicateHit =
  /** An expense already recorded — with where it came from, for the dialog's card. */
  | { kind: 'expense'; expense: Expense; rule: 'activity' | 'booking' | 'linked'; source: string }
  /** No expense yet, but the itinerary planned this amount on this day. */
  | { kind: 'planned'; activity: Activity; date: string };

type Draft = Pick<Expense, 'date' | 'amount' | 'category' | 'activityId'>;

/** Newest first: when several match, the dialog shows the latest one. */
const newest = (xs: Expense[]): Expense | undefined =>
  xs.reduce<Expense | undefined>((a, b) => (!a || b.createdAt > a.createdAt ? b : a), undefined);

function activityById(trip: Trip, id: string): Activity | undefined {
  for (const d of trip.days) {
    const a = d.activities.find((x) => x.id === id);
    if (a) return a;
  }
  return undefined;
}

/** Where an expense came from, as the dialog's chip says it. */
export function expenseSource(trip: Trip, e: Expense): string {
  if (e.bookingId) {
    const b = trip.bookings.find((x) => x.id === e.bookingId);
    return b ? `Đặt chỗ: ${b.title}` : 'Ghi từ đặt chỗ';
  }
  // An import stays an import after its activity is deleted (deleteActivity drops only
  // the activityId) — never "Ghi tay" (review PR #115).
  if (e.source === 'import') {
    const a = e.activityId ? activityById(trip, e.activityId) : undefined;
    const name = a?.title ?? e.note;
    return name ? `Nhập từ file: ${name}` : 'Nhập từ file';
  }
  if (e.activityId) {
    const a = activityById(trip, e.activityId);
    return a ? `Lịch trình: ${a.title}` : 'Ghi từ lịch trình';
  }
  // Tied to nothing: hand-logged — or left behind by a deleted booking (deleteBooking
  // keeps its entry), so not called "Ghi tay" (review PR #115). Only R4 shows these.
  return e.note ? `Ghi chú: “${e.note}”` : 'Không có ghi chú';
}

/**
 * The expense form's check (rules R1–R3 + the planned cost, issue #108 mockup):
 * - from an activity's "Chi phí": that activity already has an expense (R1) — any amount:
 *   a deposit then the rest is fine, the dialog lets it through;
 * - by hand: same amount + category as a booking's expense, ANY day — a booking's entry is
 *   dated on check-in / departure, a hand entry on the day it was paid (R2);
 * - by hand: same amount + day + category as an activity's or an import's expense (R3) —
 *   not across activities: two 100k museum tickets are two tickets;
 * - by hand: no expense matches, but an activity that day (not skipped) planned exactly
 *   this amount in this category and has no expense yet — planned costs are not spending,
 *   so it may well be the real payment: the dialog says so.
 */
export function findLikelyDuplicate(trip: Trip, draft: Draft): DuplicateHit | null {
  const hit = (e: Expense | undefined, rule: 'activity' | 'booking' | 'linked') =>
    e ? ({ kind: 'expense', expense: e, rule, source: expenseSource(trip, e) } as const) : null;

  if (draft.activityId)
    return hit(newest(trip.expenses.filter((e) => e.activityId === draft.activityId)), 'activity');

  const same = (e: Expense) => e.amount === draft.amount && e.category === draft.category;
  const booking = newest(trip.expenses.filter((e) => e.bookingId && same(e)));
  if (booking) return hit(booking, 'booking');
  // An import counts even once its activity is gone (only the activityId is dropped then).
  const linked = newest(
    trip.expenses.filter(
      (e) =>
        (e.activityId || e.source === 'import') && !e.bookingId && same(e) && e.date === draft.date,
    ),
  );
  if (linked) return hit(linked, 'linked');

  const day = trip.days.find((d) => d.date === draft.date);
  const planned = day?.activities.find(
    (a) =>
      a.status !== 'skipped' &&
      a.plannedCost === draft.amount &&
      plannedCategory(a) === draft.category &&
      !trip.expenses.some((e) => e.activityId === a.id),
  );
  return planned ? { kind: 'planned', activity: planned, date: draft.date } : null;
}

/**
 * R4's match: an entry tied to nothing (no booking, no activity) — hand-logged, or an
 * import whose activity was deleted (review PR #115) — of the booking's exact price and
 * category, any day: it was likely paid ahead, so the card still said "Chưa ghi chi".
 * Also the re-check when "Gắn khoản đó" is tapped (the entry may have changed meanwhile).
 */
export function isUnlinkedTwin(e: Expense, booking: Booking): boolean {
  return (
    !!booking.cost &&
    !e.bookingId &&
    !e.activityId &&
    e.amount === booking.cost &&
    e.category === bookingExpenseFields(booking).category
  );
}

/** R4: a booking's "Ghi chi" next to such an entry. Newest first. */
export function findUnlinkedTwin(trip: Trip, booking: Booking): Expense | undefined {
  return newest(trip.expenses.filter((e) => isUnlinkedTwin(e, booking)));
}

/** The category an activity's planned cost would be logged under (for the dialog card). */
export const plannedCategory = (a: Activity): ExpenseCategory => activityToExpenseCategory(a);
