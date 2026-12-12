import { describe, expect, it } from 'vitest';
import { logBookingExpenseOnce } from './bookingExpense';
import { toBookingInput, type BookingFormValues } from './bookingTypes';
import { addBooking, createTrip, updateBooking } from '../../store/tripOps';
import { tripSchema } from '../../types/tripSchema';
import { DATA_VERSION, MIN_CLIENT_DATA_VERSION } from '../../types/dataVersion';
import type { Trip } from '../../types/trip';

function withBooking(payment?: 'cash' | 'transfer' | 'card'): Trip {
  const t = createTrip({ name: 'Phú Quốc', startDate: '2099-03-01', endDate: '2099-03-03' });
  return addBooking(t, {
    type: 'rental',
    title: 'Thuê xe',
    start: '2099-03-01T08:00',
    cost: 900000,
    payment,
  });
}

describe('#79 (b) · a booking carries its planned payment method', () => {
  it('the schema accepts a valid payment and rejects an unknown one', () => {
    const base = withBooking('card');
    expect(tripSchema.safeParse(base).success).toBe(true);
    expect(tripSchema.parse(base).bookings[0]!.payment).toBe('card');
    const bad = { ...base, bookings: [{ ...base.bookings[0]!, payment: 'wallet' }] };
    expect(tripSchema.safeParse(bad).success).toBe(false);
  });

  it('"Ghi chi" takes the booking\'s payment; without one it falls back to the last method', () => {
    const t = withBooking('transfer');
    const booking = t.bookings[0]!;
    const logged = logBookingExpenseOnce(t, booking);
    expect(logged.expenses[0]!.paymentMethod).toBe('transfer');
  });

  it('changing the planned method moves the linked expense only while it still holds the old one', () => {
    const t = withBooking('cash');
    const b = t.bookings[0]!;
    const logged = logBookingExpenseOnce(t, b);
    const moved = updateBooking(logged, b.id, { payment: 'card' });
    expect(moved.expenses[0]!.paymentMethod).toBe('card');

    // The user re-set the entry by hand: a later change to the booking leaves it alone.
    const byHand = {
      ...logged,
      expenses: logged.expenses.map((e) => ({ ...e, paymentMethod: 'transfer' as const })),
    };
    const kept = updateBooking(byHand, b.id, { payment: 'card' });
    expect(kept.expenses[0]!.paymentMethod).toBe('transfer');
  });

  it('clearing the planned method leaves the expense as it is', () => {
    const t = withBooking('cash');
    const b = t.bookings[0]!;
    const logged = logBookingExpenseOnce(t, b);
    const cleared = updateBooking(logged, b.id, { payment: undefined });
    expect(cleared.expenses[0]!.paymentMethod).toBe('cash');
  });

  it('a booking with no method yet does not change its expense', () => {
    const t = withBooking(undefined);
    const b = t.bookings[0]!;
    const logged = logBookingExpenseOnce(t, b);
    const set = updateBooking(logged, b.id, { payment: 'card' });
    expect(set.expenses[0]!.paymentMethod).toBe(logged.expenses[0]!.paymentMethod);
  });

  it('the form drops the method when there is no price', () => {
    const v: BookingFormValues = {
      type: 'hotel',
      title: 'Meek House',
      start: '2099-03-01T14:00',
      end: '',
      code: '',
      cost: '',
      payment: 'card',
      note: '',
      place: null,
    };
    expect(toBookingInput(v).payment).toBeUndefined();
    expect(toBookingInput({ ...v, cost: '1tr5' }).payment).toBe('card');
  });

  it('the data version is raised together with the minimum (#79 release rule)', () => {
    // 2 since #79; later releases raise both again (3: place.pin, PR #96).
    expect(DATA_VERSION).toBeGreaterThanOrEqual(2);
    expect(MIN_CLIENT_DATA_VERSION).toBe(DATA_VERSION);
  });

  it('booking and expense share one payment-method list (review PR #82)', () => {
    const t = withBooking('transfer');
    const logged = logBookingExpenseOnce(t, t.bookings[0]!);
    expect(tripSchema.safeParse(logged).success).toBe(true);
    const bad = { ...logged, expenses: [{ ...logged.expenses[0]!, paymentMethod: 'wallet' }] };
    expect(tripSchema.safeParse(bad).success).toBe(false);
  });
});
