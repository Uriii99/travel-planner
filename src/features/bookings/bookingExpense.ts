import { rememberedMethod } from '../expenses/paymentMemory';
import { addExpense } from '../../store/tripOps';
import type { Booking, Trip } from '../../types/trip';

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
    category: BOOKING_EXPENSE_CATEGORY[booking.type],
    paymentMethod: rememberedMethod(),
    note: booking.title,
    bookingId: booking.id,
  });
}
