import { describe, expect, it } from 'vitest';
import type { Booking, Expense } from '../types/trip';
import { bookingExpenseFields, bookingSpreadDays, spreadAll, spreadExpense } from './bookingSpread';
import { budgetStats, categoryTotalsByDay } from './expenseStats';

/** Mockup booking-rental-split.html §5 rules + the §3/§4 example (Đà Lạt 15–18/01). */
const bk = (type: Booking['type'], start: string, end?: string, cost?: number): Booking => ({
  id: 'b',
  type,
  title: 'x',
  start,
  end,
  cost,
});

describe('bookingSpreadDays', () => {
  it.each([
    ['hotel 15→18 = 3 nights', bk('hotel', '2026-01-15T14:00', '2026-01-18T12:00'), 3],
    ['rental 15→17 = 3 days, both ends', bk('rental', '2026-01-15T08:00', '2026-01-17T18:00'), 3],
    ['date-only values work too', bk('rental', '2026-01-15', '2026-01-16'), 2],
    ['hotel, one night → not spread', bk('hotel', '2026-01-15', '2026-01-16'), undefined],
    ['hotel, same day → not spread', bk('hotel', '2026-01-15', '2026-01-15'), undefined],
    [
      'rental, same day → not spread',
      bk('rental', '2026-01-15T08:00', '2026-01-15T18:00'),
      undefined,
    ],
    ['no end → not spread', bk('hotel', '2026-01-15'), undefined],
    ['a ride is never spread', bk('bus', '2026-01-15T07:00', '2026-01-18T07:00'), undefined],
    ['capped at 60', bk('rental', '2026-01-01', '2026-12-31'), 60],
  ] as const)('%s', (_name, b, days) => {
    expect(bookingSpreadDays(b)).toBe(days);
  });
});

describe('bookingExpenseFields', () => {
  it('rental → transport, dated on pick-up, spread over its days', () => {
    expect(
      bookingExpenseFields(bk('rental', '2026-01-15T08:00', '2026-01-17T18:00', 390_000)),
    ).toEqual({ date: '2026-01-15', amount: 390_000, category: 'transport', spreadDays: 3 });
  });
});

const exp = (date: string, amount: number, over: Partial<Expense> = {}): Expense => ({
  id: `${date}-${amount}`,
  date,
  amount,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

describe('spreadExpense', () => {
  it('even parts, remainder on the last day, total exact', () => {
    const parts = spreadExpense(exp('2026-01-30', 1_000_000, { spreadDays: 3 }));
    expect(parts.map((p) => [p.date, p.amount])).toEqual([
      ['2026-01-30', 333_333],
      ['2026-01-31', 333_333],
      ['2026-02-01', 333_334],
    ]);
  });

  it('no spreadDays → the entry itself', () => {
    const e = exp('2026-01-15', 50_000);
    expect(spreadExpense(e)).toEqual([e]);
  });
});

describe('mockup example — Đà Lạt 15–18/01, budget 8,5tr, today 16/01', () => {
  const list = [
    exp('2026-01-15', 1_800_000, { category: 'stay', spreadDays: 3, note: 'Meek House' }),
    exp('2026-01-15', 390_000, { category: 'transport', spreadDays: 3, note: 'Thuê xe AB' }),
    exp('2026-01-15', 640_000, { category: 'transport' }),
    exp('2026-01-18', 640_001, { category: 'transport' }),
    exp('2026-01-15', 200_000),
    exp('2026-01-16', 250_000),
  ];
  const stats = budgetStats(list, 8_500_000, '2026-01-15', '2026-01-18', '2026-01-16');

  it('the total is not changed by spreading', () => {
    expect(stats.total).toBe(3_920_001);
    expect(spreadAll(list).reduce((s, e) => s + e.amount, 0)).toBe(3_920_001);
  });

  it('average counts only 15/01’s share (1,57tr), not the whole stay (was 3,03tr)', () => {
    expect(stats.avgPerDay).toBe(1_570_000);
    expect(stats.futureTotal).toBe(600_000 + 130_000 + 640_001);
  });

  it('per day: each night / rental day on its own date', () => {
    const byDay = Object.fromEntries(categoryTotalsByDay(list).map((d) => [d.date, d.total]));
    expect(byDay).toEqual({
      '2026-01-18': 640_001,
      '2026-01-17': 730_000,
      '2026-01-16': 980_000,
      '2026-01-15': 1_570_000,
    });
  });
});
