import { describe, expect, it } from 'vitest';
import { createTrip } from '../store/tripOps';
import type { Activity, Booking, Expense, Trip } from '../types/trip';
import { findLikelyDuplicate, findUnlinkedTwin } from './expenseDuplicate';

/** Issue #108: which new expenses ask "Khoản ghi trùng?" first. All data invented. */
const act = (over: Partial<Activity> & { id: string; title: string }): Activity => ({
  category: 'sight',
  status: 'planned',
  ...over,
});
const exp = (over: Partial<Expense> & { id: string; amount: number }): Expense => ({
  date: '2026-12-14',
  category: 'ticket',
  paymentMethod: 'cash',
  createdAt: '2026-12-10T00:00:00.000Z',
  ...over,
});
const hotel: Booking = {
  id: 'b1',
  type: 'hotel',
  title: 'Khách sạn Mường Thanh',
  start: '2026-12-20T14:00',
  end: '2026-12-22T12:00',
  cost: 2_450_000,
};

function trip(expenses: Expense[], activities: Activity[] = []): Trip {
  const t = createTrip({ name: 'Đà Nẵng', startDate: '2026-12-13', endDate: '2026-12-22' });
  return {
    ...t,
    days: t.days.map((d) => (d.date === '2026-12-14' ? { ...d, activities } : d)),
    bookings: [hotel],
    expenses,
  };
}
const cable = act({ id: 'a1', title: 'Cáp treo Bà Nà', plannedCost: 250_000 });
const museum1 = act({ id: 'm1', title: 'Bảo tàng Chăm' });
const museum2 = act({ id: 'm2', title: 'Bảo tàng Đà Nẵng' });
const draft = { date: '2026-12-14', amount: 250_000, category: 'ticket' as const };

describe('findLikelyDuplicate', () => {
  it('R1: an activity that already has an expense — any amount', () => {
    const t = trip([exp({ id: 'e1', amount: 100_000, activityId: 'a1' })], [cable]);
    const hit = findLikelyDuplicate(t, { ...draft, amount: 150_000, activityId: 'a1' });
    expect(hit).toMatchObject({ kind: 'expense', rule: 'activity', expense: { id: 'e1' } });
  });

  it('R1: never across activities — two 100k museum tickets are two tickets', () => {
    const t = trip([exp({ id: 'e1', amount: 100_000, activityId: 'm1' })], [museum1, museum2]);
    expect(findLikelyDuplicate(t, { ...draft, amount: 100_000, activityId: 'm2' })).toBeNull();
  });

  it('R2: by hand vs a booking expense — same amount + category, ANY day', () => {
    const t = trip([
      exp({ id: 'e1', amount: 2_450_000, category: 'stay', date: '2026-12-20', bookingId: 'b1' }),
    ]);
    const hit = findLikelyDuplicate(t, {
      date: '2026-12-15',
      amount: 2_450_000,
      category: 'stay',
    });
    expect(hit).toMatchObject({ rule: 'booking', source: 'Đặt chỗ: Khách sạn Mường Thanh' });
    // Another category: not the same money.
    expect(
      findLikelyDuplicate(t, { date: '2026-12-15', amount: 2_450_000, category: 'food' }),
    ).toBeNull();
  });

  it('R3: by hand vs an activity / import expense — same amount, day and category', () => {
    const imported = exp({ id: 'e1', amount: 250_000, activityId: 'a1', source: 'import' });
    const t = trip([imported], [cable]);
    expect(findLikelyDuplicate(t, draft)).toMatchObject({
      rule: 'linked',
      source: 'Nhập từ file: Cáp treo Bà Nà',
    });
    expect(findLikelyDuplicate(t, { ...draft, date: '2026-12-15' })).toBeNull();
    expect(findLikelyDuplicate(t, { ...draft, amount: 250_001 })).toBeNull();
  });

  it('R3: an import whose activity was deleted still counts — and is not "Ghi tay"', () => {
    // deleteActivity drops only the activityId; source 'import' stays.
    const orphan = exp({ id: 'e1', amount: 250_000, source: 'import', note: 'Cáp treo' });
    expect(findLikelyDuplicate(trip([orphan]), draft)).toMatchObject({
      rule: 'linked',
      expense: { id: 'e1' },
      source: 'Nhập từ file: Cáp treo',
    });
    // No title and no note: no dangling colon.
    const bare = exp({ id: 'e2', amount: 250_000, source: 'import' });
    expect(findLikelyDuplicate(trip([bare]), draft)).toMatchObject({ source: 'Nhập từ file' });
  });

  it('planned cost: by hand, same amount + day as an activity with no expense yet', () => {
    const t = trip([], [cable]);
    expect(findLikelyDuplicate(t, draft)).toMatchObject({ kind: 'planned', activity: cable });
    // The activity already has its expense: R3 asks instead (or nothing if it differs).
    const logged = trip([exp({ id: 'e1', amount: 250_000, activityId: 'a1' })], [cable]);
    expect(findLikelyDuplicate(logged, draft)).toMatchObject({ kind: 'expense' });
  });

  it('planned cost: not a skipped activity, not another category', () => {
    expect(findLikelyDuplicate(trip([], [{ ...cable, status: 'skipped' }]), draft)).toBeNull();
    // A sight is logged as "ticket": 250k of food that day is other money.
    expect(findLikelyDuplicate(trip([], [cable]), { ...draft, category: 'food' })).toBeNull();
  });

  it('two hand-logged entries are never compared (the morning coffee)', () => {
    const t = trip([exp({ id: 'e1', amount: 30_000, category: 'food', note: 'cà phê' })]);
    expect(findLikelyDuplicate(t, { ...draft, amount: 30_000, category: 'food' })).toBeNull();
  });

  it('several matches: the newest one is shown', () => {
    const t = trip([
      exp({ id: 'old', amount: 2_450_000, category: 'stay', bookingId: 'b1' }),
      exp({
        id: 'new',
        amount: 2_450_000,
        category: 'stay',
        bookingId: 'b1',
        createdAt: '2026-12-12T00:00:00.000Z',
      }),
    ]);
    const hit = findLikelyDuplicate(t, { ...draft, amount: 2_450_000, category: 'stay' });
    expect(hit).toMatchObject({ expense: { id: 'new' } });
  });
});

describe('findUnlinkedTwin (R4)', () => {
  it('a hand-logged entry of the booking’s amount and category, any day', () => {
    const t = trip([exp({ id: 'e1', amount: 2_450_000, category: 'stay', note: 'cọc ks' })]);
    expect(findUnlinkedTwin(t, hotel)?.id).toBe('e1');
  });

  it('an import whose activity was deleted is tied to nothing either: offered', () => {
    const t = trip([exp({ id: 'i', amount: 2_450_000, category: 'stay', source: 'import' })]);
    expect(findUnlinkedTwin(t, hotel)?.id).toBe('i');
  });

  it('ignores linked, other-category and other-amount entries', () => {
    const t = trip([
      exp({ id: 'a', amount: 2_450_000, category: 'stay', activityId: 'x' }),
      exp({ id: 'i', amount: 2_450_000, category: 'stay', source: 'import', activityId: 'x' }),
      exp({ id: 'c', amount: 2_450_000, category: 'food' }),
      exp({ id: 'n', amount: 2_400_000, category: 'stay' }),
    ]);
    expect(findUnlinkedTwin(t, hotel)).toBeUndefined();
    expect(findUnlinkedTwin(t, { ...hotel, cost: undefined })).toBeUndefined();
  });
});
