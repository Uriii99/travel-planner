import { rememberedMethod } from '../expenses/paymentMemory';
import { formatVnd } from '../../lib/money';
import { showToast } from '../../store/toast';
import { addExpense, deleteExpense } from '../../store/tripOps';
import type { Booking, Trip } from '../../types/trip';
import { knownType } from './bookingTypes';

/**
 * One-tap expense logging from a booking's price (owner decision): never automatic —
 * a booking is not a payment (hotels are often paid at check-out). The toast offers
 * "Ghi chi …" once; the bookingId link on the created entry is the duplicate guard,
 * so the same money can never land twice even if the action fires again somehow.
 */
export const BOOKING_EXPENSE_CATEGORY = {
  flight: 'transport',
  train: 'transport',
  bus: 'transport',
  hotel: 'stay',
  other: 'other',
} as const;

/** Add the booking's cost as a linked expense — a no-op when one already carries the link. */
export function logBookingExpenseOnce(trip: Trip, booking: Booking): Trip {
  if (!booking.cost) return trip;
  if (trip.expenses.some((e) => e.bookingId === booking.id)) return trip;
  return addExpense(trip, {
    date: booking.start.slice(0, 10),
    amount: booking.cost,
    category: BOOKING_EXPENSE_CATEGORY[knownType(booking.type)],
    paymentMethod: rememberedMethod(),
    note: booking.title,
    bookingId: booking.id,
  });
}

/**
 * The "Ghi chi …" toast action of a freshly added booking. Confirms only what really
 * happened (review PR #55): a cap-full list, a booking deleted meanwhile, a price removed
 * or an entry already linked each get their own message instead of a false "Đã ghi chi".
 * The success toast carries "Hoàn tác" for the expense it just created — the booking's
 * own add-undo is replaced by it, so a mistaken tap must stay reversible.
 */
export function bookingExpenseAction(
  update: (fn: (t: Trip) => Trip) => void,
  bookingId: string,
  cost: number,
  title: string,
) {
  return {
    label: `Ghi chi ${formatVnd(cost)}`,
    // Touches only the store: still valid after leaving the trip page.
    keep: true,
    onClick: () => {
      // An object, not a let: TypeScript cannot see assignments made inside the updater
      // closure and would narrow a plain variable to its initial value.
      const out: { result: 'ok' | 'gone' | 'nocost' | 'linked' | 'full' } = { result: 'gone' };
      let expenseId: string | undefined;
      let amount = cost;
      update((t) => {
        const booking = t.bookings.find((b) => b.id === bookingId);
        if (!booking) return t;
        if (!booking.cost) {
          out.result = 'nocost';
          return t;
        }
        if (t.expenses.some((e) => e.bookingId === bookingId)) {
          out.result = 'linked';
          return t;
        }
        const next = logBookingExpenseOnce(t, booking);
        if (next === t) {
          out.result = 'full';
          return t;
        }
        out.result = 'ok';
        amount = booking.cost;
        expenseId = next.expenses.find((e) => e.bookingId === bookingId)?.id;
        return next;
      });
      const r = out.result;
      if (r === 'ok') {
        const id = expenseId;
        showToast(`Đã ghi chi ${formatVnd(amount)} cho “${title}”`, () =>
          update((t) => (id && t.expenses.some((e) => e.id === id) ? deleteExpense(t, id) : t)),
        );
      } else if (r === 'full') showToast('Không ghi được — đã đủ số khoản chi tối đa');
      else if (r === 'linked') showToast('Khoản chi của đặt chỗ này đã được ghi rồi');
      else if (r === 'nocost') showToast('Không ghi được — đặt chỗ này không còn giá');
      else showToast('Không ghi được — đặt chỗ này đã bị xóa');
    },
  };
}
