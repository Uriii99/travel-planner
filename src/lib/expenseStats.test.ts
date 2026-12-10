import { describe, expect, it } from 'vitest';
import type { Expense } from '../types/trip';
import {
  budgetStats,
  byCategory,
  categoryTotals,
  categoryTotalsByDay,
  byDate,
  byPaymentMethod,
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

  // Trip 03-10..03-12; today 03-11 (day 2).
  const stats = (budget?: number, list = expenses) =>
    budgetStats(list, budget, '2026-03-10', '2026-03-12', '2026-03-11');

  it('budgetStats: remaining/percent', () => {
    const s = stats(500000);
    expect(s.total).toBe(200000);
    expect(s.remaining).toBe(300000);
    expect(s.percent).toBe(40);
  });

  it('budgetStats without budget: nulls, no NaN', () => {
    const s = stats(undefined);
    expect(s.remaining).toBeNull();
    expect(s.percent).toBeNull();
    expect(s.budgetPerDay).toBeNull();
    expect(s.perDayLeft).toBeNull();
  });

  it('budgetStats over budget: negative remaining, percent > 100', () => {
    const s = stats(150000);
    expect(s.remaining).toBe(-50000);
    expect(s.percent).toBe(133);
  });

  it('empty expenses: zeroes, no crash', () => {
    const s = stats(100000, []);
    expect(s.total).toBe(0);
    expect(s.avgPerDay).toBe(0); // day 1 ended with nothing spent
  });
});

/**
 * Mockup v9 (spec §5.4): trip 01/12–07/12, budget 12tr, one entry per day. The average
 * counts only days that ENDED before today (today never in the divisor); "per day left"
 * spreads what is left over the days left, today included.
 */
describe('budgetStats — mockup v9 scenarios', () => {
  const START = '2026-12-01';
  const END = '2026-12-07';
  const B = 12_000_000;
  const DAILY = [2_570_000, 900_000, 1_240_000, 980_000, 860_000, 1_150_000, 340_000];
  const e = (date: string, amount: number): Expense =>
    ({ id: `${date}-${amount}`, date, amount, category: 'food', paymentMethod: 'cash' }) as Expense;
  /** The first n days' entries (day k dated 2026-12-0k). */
  const upTo = (n: number) => DAILY.slice(0, n).map((a, i) => e(`2026-12-0${i + 1}`, a));

  it.each([
    // [name, expenses, budget, today, expected subset]
    [
      // Expense groups (mockup expense-groups §2): what is left ÷ trip days, not budget ÷ days.
      'A1 before, deposit: what is left over the trip days',
      [e('2026-11-25', 900_000)],
      B,
      '2026-11-25',
      {
        phase: 'before',
        daysDone: 0,
        avgPerDay: null,
        budgetPerDay: 1_714_286,
        perDayLeft: 1_585_714,
      },
    ],
    [
      'B1 day 1 evening',
      upTo(1),
      B,
      '2026-12-01',
      {
        phase: 'during',
        dayIndex: 1,
        daysDone: 0,
        avgPerDay: null,
        daysLeft: 7,
        perDayLeft: 1_347_143,
      },
    ],
    [
      'B2 day 3 morning',
      upTo(2),
      B,
      '2026-12-03',
      { dayIndex: 3, daysDone: 2, avgPerDay: 1_735_000, daysLeft: 5, perDayLeft: 1_706_000 },
    ],
    [
      'B3 day 3 evening — the average does not move',
      upTo(3),
      B,
      '2026-12-03',
      { daysDone: 2, avgPerDay: 1_735_000, perDayLeft: 1_458_000 },
    ],
    [
      'B4 future-dated ticket',
      [...upTo(3), e('2026-12-05', 500_000)],
      B,
      '2026-12-03',
      { avgPerDay: 1_735_000, futureTotal: 500_000, perDayLeft: 1_358_000 },
    ],
    [
      'B5 over budget',
      [...upTo(4), e('2026-12-04', 6_710_000), e('2026-12-05', 600_000)],
      B,
      '2026-12-05',
      { daysDone: 4, avgPerDay: 3_100_000, remaining: -1_000_000, perDayLeft: null },
    ],
    [
      'B6 budget used up',
      [e('2026-12-01', 11_600_000), e('2026-12-06', 400_000)],
      B,
      '2026-12-06',
      { daysDone: 5, avgPerDay: 2_320_000, remaining: 0, perDayLeft: null },
    ],
    [
      'B7 last day morning',
      upTo(6),
      B,
      '2026-12-07',
      {
        dayIndex: 7,
        daysDone: 6,
        avgPerDay: 1_283_333,
        daysLeft: 1,
        remaining: 4_300_000,
        perDayLeft: 4_300_000,
      },
    ],
    [
      'B8 no budget',
      upTo(3),
      undefined,
      '2026-12-03',
      { avgPerDay: 1_735_000, budgetPerDay: null, perDayLeft: null, daysLeft: 5 },
    ],
    [
      'C1 after, under budget',
      upTo(7),
      B,
      '2026-12-08',
      { phase: 'after', daysDone: 7, avgPerDay: 1_148_571, budgetPerDay: 1_714_286 },
    ],
    [
      'C1b after — a taxi dated after the trip is outside the plan, not in the average',
      [...upTo(7), e('2026-12-08', 70_000)],
      B,
      '2026-12-09',
      { phase: 'after', avgPerDay: 1_148_571 },
    ],
    [
      'A pre-trip deposit stays out of the average during the trip',
      [e('2026-11-25', 900_000), ...upTo(1)],
      B,
      '2026-12-02',
      { daysDone: 1, avgPerDay: 2_570_000 },
    ],
  ] as const)('%s', (_name, list, budget, today, expected) => {
    expect(budgetStats([...list], budget, START, END, today)).toMatchObject(expected);
  });

  it('B9 one-day trip: no average while it runs, ÷1 after', () => {
    const list = [e('2026-12-01', 800_000)];
    expect(budgetStats(list, 2_000_000, START, START, '2026-12-01')).toMatchObject({
      avgPerDay: null,
      daysLeft: 1,
      perDayLeft: 1_200_000,
    });
    expect(budgetStats(list, 2_000_000, START, START, '2026-12-02').avgPerDay).toBe(800_000);
  });

  it('an end date before the start counts as one day (no ÷0, no negative days)', () => {
    const s = budgetStats([e('2026-12-01', 900_000)], B, '2026-12-10', '2026-12-08', '2026-12-11');
    expect(s.tripDays).toBe(1);
    // Dated outside that range: not variable spending, so the average is 0 (still no ÷0).
    expect(s.avgPerDay).toBe(0);
    expect(s.groups.outside).toBe(900_000);
  });

  // Mockup expense-groups §2 (Đà Lạt 15–18/01, budget 8,5tr).
  describe('expense groups', () => {
    const S = '2026-01-15';
    const E = '2026-01-18';
    const x = (date: string, amount: number, extra: Partial<Expense> = {}): Expense =>
      ({ ...e(date, amount), id: `${date}-${amount}-${extra.note ?? ''}`, ...extra }) as Expense;
    const list = [
      x('2026-01-02', 3_000_000, { note: 'flight' }),
      x('2026-01-15', 1_800_000, { fixed: true, spreadDays: 3 }),
      x('2026-01-15', 390_000, { bookingId: 'b-rental', spreadDays: 3 }), // legacy: no flag
      x('2026-01-15', 640_000, { fixed: true, note: 'bus out' }),
      x('2026-01-15', 200_000, { note: 'bánh căn' }),
      x('2026-01-15', 80_000, { note: 'grab' }),
      x('2026-01-16', 250_000, { note: 'lunch' }),
      x('2026-01-16', 120_000, { note: 'ticket' }),
      x('2026-01-18', 640_000, { fixed: true, note: 'bus back' }),
    ];

    it('during: the average counts variable parts of past days only', () => {
      const s = budgetStats(list, 8_500_000, S, E, '2026-01-16');
      expect(s.groups).toMatchObject({ fixed: 3_470_000, variable: 650_000, outside: 3_000_000 });
      expect(s.groups.outsideBefore).toBe(3_000_000);
      expect(s.avgPerDay).toBe(280_000);
      // The fixed bus back on 18/01 is not "of the days after".
      expect(s.futureTotal).toBe(0);
      expect(s.perDayLeft).toBe(460_000); // 1,38tr ÷ 3 days left
    });

    it('before: what is left ÷ trip days', () => {
      const s = budgetStats([...list.slice(0, 4), list[8]!], 8_500_000, S, E, '2026-01-10');
      expect(s.perDayLeft).toBe(507_500); // (8,5tr − 6,47tr) ÷ 4
    });

    it('after: variable ÷ trip days vs. the budget share for variable spending', () => {
      const more = [
        ...list,
        x('2026-01-17', 300_000, { note: 'a' }),
        x('2026-01-18', 150_000, { note: 'b' }),
        x('2026-01-19', 150_000, { note: 'taxi home' }),
      ];
      const s = budgetStats(more, 8_500_000, S, E, '2026-01-20');
      expect(s.avgPerDay).toBe(275_000); // 1,1tr ÷ 4
      expect(s.groups.outsideAfter).toBe(150_000);
      expect(s.variableBudgetPerDay).toBe(470_000); // (8,5tr − 3,47tr − 3,15tr) ÷ 4
      expect(s.perDayLeft).toBeNull();
    });

    // Review PR #70: after the trip, parts spread past the return are not trip days.
    it('after: a variable spread past the return counts only its trip-day parts', () => {
      const rent = x('2026-01-18', 900_000, { note: 'rent', spreadDays: 3 }); // 18–20/01
      const s = budgetStats([rent], undefined, S, E, '2026-01-25');
      expect(s.avgBase).toBe(300_000);
      expect(s.avgPerDay).toBe(75_000); // 300k ÷ 4
      expect(s.futureTotal).toBe(600_000);
      // On the last trip day it counted 0 (today never counts) — no jump past the trip.
      expect(budgetStats([rent], undefined, S, E, '2026-01-18').futureTotal).toBe(600_000);
    });

    it('an unticked linked entry is variable; a ticked hand entry is fixed', () => {
      const s = budgetStats(
        [
          x('2026-01-15', 100_000, { bookingId: 'b', fixed: false }),
          x('2026-01-02', 50_000, { fixed: true }),
        ],
        undefined,
        S,
        E,
        '2026-01-16',
      );
      expect(s.groups).toMatchObject({ fixed: 50_000, variable: 100_000, outside: 0 });
      expect(s.variableBudgetPerDay).toBeNull();
    });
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

// Review PR #75 (#74): a category from a newer build counts as "other", never lost.
describe('unknown category from a newer build', () => {
  const odd = { ...exp({ amount: 50_000 }), category: 'insurance' } as unknown as Expense;
  it('byCategory and categoryTotals count it under "other"', () => {
    expect(byCategory([odd, exp({ category: 'other', amount: 10_000 })])).toEqual({
      other: 60_000,
    });
    expect(categoryTotals([odd])).toEqual([{ category: 'other', amount: 50_000 }]);
  });
});
