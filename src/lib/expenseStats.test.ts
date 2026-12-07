import { describe, expect, it } from 'vitest';
import type { Expense, Trip } from '../types/trip';
import {
  budgetStats,
  byCategory,
  categoryTotals,
  categoryTotalsByDay,
  byDate,
  byPaymentMethod,
  plannedTotal,
  plannedVsActualByCategory,
  plannedVsActualByDay,
  totalSpent,
} from './expenseStats';

const exp = (over: Partial<Expense>): Expense => ({
  id: over.id ?? crypto.randomUUID(),
  date: '2026-03-10',
  amount: 0,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-03-10T00:00:00.000Z',
  ...over,
});

const trip = (over: Partial<Trip>): Trip => ({
  id: 't',
  name: 'x',
  startDate: '2026-03-10',
  endDate: '2026-03-12',
  days: [],
  bookings: [],
  expenses: [],
  checklist: [],
  version: 1,
  updatedAt: '',
  ...over,
});

describe('expense aggregation', () => {
  const expenses = [
    exp({ date: '2026-03-10', amount: 50000, category: 'food', paymentMethod: 'cash' }),
    exp({ date: '2026-03-10', amount: 30000, category: 'transport', paymentMethod: 'transfer' }),
    exp({ date: '2026-03-11', amount: 120000, category: 'food', paymentMethod: 'cash' }),
  ];

  it('totals and splits exactly with integer math', () => {
    expect(totalSpent(expenses)).toBe(200000);
    expect(byCategory(expenses)).toEqual({ food: 170000, transport: 30000 });
    expect(byPaymentMethod(expenses)).toEqual({ cash: 170000, transfer: 30000, card: 0 });
    expect(byDate(expenses)).toEqual([
      { date: '2026-03-10', total: 80000 },
      { date: '2026-03-11', total: 120000 },
    ]);
  });

  it('budgetStats: remaining/percent/avg/largest', () => {
    const s = budgetStats(expenses, 500000, 3, 2);
    expect(s.total).toBe(200000);
    expect(s.remaining).toBe(300000);
    expect(s.percent).toBe(40);
    expect(s.avgPerDay).toBe(100000);
    expect(s.largest?.amount).toBe(120000);
  });

  it('budgetStats without budget: nulls, no NaN', () => {
    const s = budgetStats(expenses, undefined, 3, 2);
    expect(s.remaining).toBeNull();
    expect(s.percent).toBeNull();
  });

  it('budgetStats over budget: negative remaining, percent > 100', () => {
    const s = budgetStats(expenses, 150000, 3, 3);
    expect(s.remaining).toBe(-50000);
    expect(s.percent).toBe(133);
  });

  it('empty expenses: zeroes, no crash', () => {
    const s = budgetStats([], 100000, 3, 1);
    expect(s.total).toBe(0);
    expect(s.largest).toBeNull();
    expect(s.avgPerDay).toBe(0);
  });
});

describe('planned vs actual', () => {
  const t = trip({
    days: [
      {
        id: 'd1',
        date: '2026-03-10',
        activities: [
          {
            id: 'a1',
            title: 'x',
            category: 'sight',
            status: 'planned',
            plannedCost: 100000,
          },
          { id: 'a2', title: 'y', category: 'food', status: 'planned', plannedCost: 80000 },
        ],
      },
      { id: 'd2', date: '2026-03-11', activities: [] },
    ],
    bookings: [
      {
        id: 'b1',
        type: 'hotel',
        title: 'khách sạn',
        start: '2026-03-10T14:00',
        cost: 500000,
      },
    ],
    expenses: [exp({ date: '2026-03-10', amount: 90000, category: 'food' })],
  });

  it('plannedTotal sums activities + bookings', () => {
    expect(plannedTotal(t)).toEqual({ activities: 180000, bookings: 500000, total: 680000 });
  });

  it('byDay merges activity plannedCost + booking cost on the booking start date', () => {
    const rows = plannedVsActualByDay(t);
    const d1 = rows.find((r) => r.date === '2026-03-10')!;
    expect(d1.planned).toBe(680000); // 100k sight + 80k food + 500k hotel
    expect(d1.actual).toBe(90000);
    const d2 = rows.find((r) => r.date === '2026-03-11')!;
    expect(d2.planned).toBe(0);
    expect(d2.actual).toBe(0);
  });

  it('byCategory maps sight→ticket, move→transport, hotel→stay', () => {
    const rows = plannedVsActualByCategory(t);
    expect(rows.find((r) => r.category === 'ticket')!.planned).toBe(100000);
    expect(rows.find((r) => r.category === 'food')!.planned).toBe(80000);
    expect(rows.find((r) => r.category === 'stay')!.planned).toBe(500000);
    expect(rows.find((r) => r.category === 'food')!.actual).toBe(90000);
  });
});

describe('average per day (TB / Trung bình)', () => {
  const pay = (amount: number): Expense =>
    ({
      id: `e${amount}`,
      amount,
      date: '2026-08-08',
      category: 'food',
      paymentMethod: 'cash',
    }) as Expense;

  it('after the trip: whole total ÷ trip length — 4 days, 10tr → 2.5tr', () => {
    const s = budgetStats([pay(10_000_000)], undefined, 4, 9);
    expect(s.ended).toBe(true);
    expect(s.started).toBe(true);
    expect(s.avgDays).toBe(4);
    expect(s.tripDays).toBe(4);
    expect(s.avgPerDay).toBe(2_500_000);
  });

  it('during the trip: divides by the days elapsed so far', () => {
    const s = budgetStats([pay(10_000_000)], undefined, 4, 2);
    expect(s.ended).toBe(false);
    expect(s.avgDays).toBe(2);
    expect(s.avgPerDay).toBe(5_000_000);
  });

  it('before the trip: not started — no per-day number is meant to be shown', () => {
    const s = budgetStats([pay(3_000_000)], undefined, 4, -5);
    expect(s.started).toBe(false);
    expect(s.ended).toBe(false);
  });
});

describe('categoryTotals (the day categories)', () => {
  const e = (id: string, category: Expense['category'], amount: number): Expense =>
    ({ id, amount, date: '2026-01-15', category, paymentMethod: 'cash' }) as Expense;

  it('sums per category, biggest first, empty categories left out', () => {
    const out = categoryTotals([
      e('a', 'transport', 130_000),
      e('b', 'stay', 1_800_000),
      e('c', 'transport', 640_000),
    ]);
    expect(out).toEqual([
      { category: 'stay', amount: 1_800_000 },
      { category: 'transport', amount: 770_000 },
    ]);
  });

  it('no expenses → no categories', () => {
    expect(categoryTotals([])).toEqual([]);
  });
});

describe('categoryTotalsByDay', () => {
  const e = (id: string, date: string, category: Expense['category'], amount: number): Expense =>
    ({ id, amount, date, category, paymentMethod: 'cash' }) as Expense;

  it('groups by day, newest first, each day with its own category totals', () => {
    const out = categoryTotalsByDay([
      e('a', '2026-01-15', 'stay', 1_800_000),
      e('b', '2026-01-16', 'food', 200_000),
      e('c', '2026-01-15', 'transport', 770_000),
      e('d', '2026-01-16', 'food', 100_000),
    ]);
    expect(out).toEqual([
      { date: '2026-01-16', total: 300_000, categories: [{ category: 'food', amount: 300_000 }] },
      {
        date: '2026-01-15',
        total: 2_570_000,
        categories: [
          { category: 'stay', amount: 1_800_000 },
          { category: 'transport', amount: 770_000 },
        ],
      },
    ]);
  });

  it('no expenses → no days', () => {
    expect(categoryTotalsByDay([])).toEqual([]);
  });
});
