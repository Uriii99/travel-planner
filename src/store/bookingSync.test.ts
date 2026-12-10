import { describe, expect, it } from 'vitest';
import type { Booking, Expense, Trip } from '../types/trip';
import { tripSchema } from '../types/tripSchema';
import { createTrip, deleteBooking, rekeyTrip, restoreBooking, updateBooking } from './tripOps';

/** Booking ↔ linked expense (mockup booking-rental-split §2/§5). Data invented. */
const rental: Booking = {
  id: 'bk1',
  type: 'rental',
  title: 'Thuê xe AB',
  start: '2026-01-15T08:00',
  end: '2026-01-17T18:00',
  cost: 390_000,
};
const linked: Expense = {
  id: 'e1',
  date: '2026-01-15',
  amount: 390_000,
  category: 'transport',
  paymentMethod: 'transfer',
  note: 'Thuê xe AB',
  bookingId: 'bk1',
  spreadDays: 3,
  createdAt: '2026-01-10T00:00:00.000Z',
};
const other: Expense = { ...linked, id: 'e2', bookingId: undefined, spreadDays: undefined };

const trip = (): Trip => ({
  ...createTrip({ name: 'Đà Lạt', startDate: '2026-01-15', endDate: '2026-01-18' }),
  bookings: [rental],
  expenses: [linked, other],
});

describe('updateBooking keeps the linked expense in step', () => {
  it('new return day + price → amount and spread days follow; note, method kept', () => {
    const t = updateBooking(trip(), 'bk1', { end: '2026-01-18T18:00', cost: 520_000 });
    expect(t.expenses[0]).toMatchObject({
      amount: 520_000,
      spreadDays: 4,
      date: '2026-01-15',
      note: 'Thuê xe AB',
      paymentMethod: 'transfer',
      bookingId: 'bk1',
    });
    expect(t.expenses[1]).toBe(other);
  });

  it('type changed to "Khác" → category other, no spread', () => {
    const t = updateBooking(trip(), 'bk1', { type: 'other' });
    expect(t.expenses[0]).toMatchObject({ category: 'other', spreadDays: undefined });
  });

  it('a hand edit survives an edit of title / code / note (review PR #64)…', () => {
    const t0 = trip();
    t0.expenses[0] = { ...linked, amount: 130_000, category: 'other', spreadDays: 2 };
    const t = updateBooking(t0, 'bk1', { code: 'HD-1', note: 'cọc' });
    expect(t.expenses[0]).toBe(t0.expenses[0]);
  });

  it('…and when the price / dates change: a field set by hand stays, the others follow', () => {
    const t0 = trip();
    t0.expenses[0] = { ...linked, amount: 350_000 }; // the price really paid, after a discount
    const t = updateBooking(t0, 'bk1', { cost: 400_000, end: '2026-01-18T18:00' });
    expect(t.expenses[0]).toMatchObject({ amount: 350_000, spreadDays: 4 });
  });

  it('a rename carries over to the note while it is still the old title', () => {
    const renamed = updateBooking(trip(), 'bk1', { title: 'Thuê xe Honda' });
    expect(renamed.expenses[0]).toMatchObject({ note: 'Thuê xe Honda', amount: 390_000 });
    const t0 = trip();
    t0.expenses[0] = { ...linked, note: 'Xe máy' };
    expect(updateBooking(t0, 'bk1', { title: 'Thuê xe Honda' }).expenses[0]!.note).toBe('Xe máy');
  });

  it('price removed → entry kept, link dropped', () => {
    const t = updateBooking(trip(), 'bk1', { cost: undefined });
    expect(t.expenses).toHaveLength(2);
    expect(t.expenses[0]).toMatchObject({ id: 'e1', amount: 390_000, bookingId: undefined });
    // Still a fixed cost once unlinked (lib/expenseGroups).
    expect(t.expenses[0]!.fixed).toBe(true);
  });
});

it('a duplicate link (two offline "Ghi chi") — only the first entry follows (review PR #64)', () => {
  const t0 = trip();
  t0.expenses = [linked, { ...linked, id: 'e3' }];
  const t = updateBooking(t0, 'bk1', { cost: 520_000 });
  expect(t.expenses[0]!.amount).toBe(520_000);
  expect(t.expenses[1]).toBe(t0.expenses[1]);
});

it('a removed price unlinks a duplicate link too (review PR #64)', () => {
  const t0 = trip();
  t0.expenses = [linked, { ...linked, id: 'e3' }];
  const t = updateBooking(t0, 'bk1', { cost: undefined });
  expect(t.expenses.map((e) => e.bookingId)).toEqual([undefined, undefined]);
  expect(deleteBooking(t, 'bk1').expenses).toHaveLength(2);
});

it('a legacy entry without spreadDays gets it on a date change (review PR #64)', () => {
  const t0 = trip();
  t0.expenses[0] = { ...linked, spreadDays: undefined };
  const t = updateBooking(t0, 'bk1', { end: '2026-01-18T18:00' });
  expect(t.expenses[0]!.spreadDays).toBe(4);
});

// Review PR #70: "Chia đều cho 1" stores no spread; the flag the form saves tells it apart
// from a legacy entry, so the hand choice is kept.
it('a split turned off by hand stays off on a date change', () => {
  const t0 = trip();
  t0.expenses[0] = { ...linked, spreadDays: undefined, fixed: true };
  const t = updateBooking(t0, 'bk1', { end: '2026-01-18T18:00' });
  expect(t.expenses[0]!.spreadDays).toBeUndefined();
  t0.expenses[0] = { ...linked, spreadDays: undefined, fixed: false };
  expect(updateBooking(t0, 'bk1', { end: '2026-01-18T18:00' }).expenses[0]!.spreadDays).toBe(
    undefined,
  );
});

// Review PR #70: a booking whose price was already gone (an older client kept the link)
// is not unlinked by an edit of its title / note.
it('an edit that does not remove the price never unlinks', () => {
  const t0 = trip();
  t0.bookings = [{ ...rental, cost: undefined }];
  const t = updateBooking(t0, 'bk1', { note: 'cọc 0đ' });
  expect(t.expenses[0]).toEqual(linked);
});

describe('deleteBooking / restoreBooking', () => {
  // Decision #6 C: the money may really be spent — the entry stays, unlinked, still fixed.
  it('delete keeps the linked expense, unlinked and fixed; others untouched', () => {
    const t = deleteBooking(trip(), 'bk1');
    expect(t.bookings).toEqual([]);
    expect(t.expenses).toEqual([{ ...linked, bookingId: undefined, fixed: true }, other]);
  });

  it('delete keeps an unticked "Khoản cố định" unticked', () => {
    const t0 = trip();
    t0.expenses = [{ ...linked, fixed: false }];
    expect(deleteBooking(t0, 'bk1').expenses[0]!.fixed).toBe(false);
  });

  // Review PR #70: a legacy entry (no flag, no spread) relinked as it was, so its spread
  // follows the booking again on the next date change.
  it('restore drops the flag delete added; a flag set by hand stays', () => {
    const legacy = { ...linked, spreadDays: undefined };
    const t0 = { ...trip(), expenses: [legacy, other] };
    const t = restoreBooking(deleteBooking(t0, 'bk1'), rental, [legacy]);
    expect(t.expenses[0]).toEqual(legacy);
    expect(updateBooking(t, 'bk1', { end: '2026-01-18T18:00' }).expenses[0]!.spreadDays).toBe(4);
    const gone = deleteBooking(t0, 'bk1');
    gone.expenses[0] = { ...gone.expenses[0]!, fixed: false };
    expect(restoreBooking(gone, rental, [legacy]).expenses[0]!.fixed).toBe(false);
  });

  it('restore relinks the kept entry without undoing a hand edit made meanwhile', () => {
    const t0 = deleteBooking(trip(), 'bk1');
    const edited = {
      ...t0,
      expenses: t0.expenses.map((e) => (e.id === 'e1' ? { ...e, amount: 1 } : e)),
    };
    const t = restoreBooking(edited, rental, [linked]);
    expect(t.expenses.find((e) => e.id === 'e1')).toMatchObject({ bookingId: 'bk1', amount: 1 });
    expect(t.expenses.find((e) => e.id === 'e2')!.bookingId).toBeUndefined();
  });

  it('restore brings both back, never duplicating', () => {
    const t = restoreBooking(deleteBooking(trip(), 'bk1'), rental, [linked]);
    expect(t.bookings).toEqual([rental]);
    expect(t.expenses.map((e) => e.id).sort()).toEqual(['e1', 'e2']);
    expect(restoreBooking(t, rental, [linked])).toBe(t);
  });

  it('booking already back (sync) — its missing expense still comes back', () => {
    const t0 = deleteBooking(trip(), 'bk1');
    const t = restoreBooking({ ...t0, bookings: [rental] }, rental, [linked]);
    expect(t.bookings).toEqual([rental]);
    expect(t.expenses.map((e) => e.id).sort()).toEqual(['e1', 'e2']);
  });
});

describe('server schema', () => {
  it('accepts a rental booking and a spread entry', () => {
    expect(tripSchema.safeParse(trip()).success).toBe(true);
  });

  it.each([1, 61, 2.5])('rejects spreadDays %s', (spreadDays) => {
    const t = trip();
    t.expenses = [{ ...linked, spreadDays }];
    expect(tripSchema.safeParse(t).success).toBe(false);
  });
});

// Review PR #70: a backup restore drops a link to a booking that is gone (deletes before
// this change kept it) — the entry keeps the group it had while linked.
it('rekeyTrip keeps an entry with a dangling booking link fixed', () => {
  const t0 = { ...trip(), bookings: [] }; // the booking was deleted, the link left behind
  const r = rekeyTrip(t0);
  const kept = r.expenses.find((e) => e.amount === linked.amount && e.spreadDays === 3)!;
  expect(kept).toMatchObject({ bookingId: undefined, fixed: true });
  // An entry whose booking is still there keeps the link (remapped) and gets no flag.
  const live = rekeyTrip(trip()).expenses.find((e) => e.spreadDays === 3)!;
  expect(live.bookingId).toBeDefined();
  expect(live.fixed).toBeUndefined();
  // Unlinked entries are untouched.
  expect(r.expenses.find((e) => e.spreadDays === undefined)!.fixed).toBeUndefined();
});
