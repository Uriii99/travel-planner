import { describe, expect, it } from 'vitest';
import { EXPENSE_CATEGORY_KEYS, knownCategory } from '../../lib/expenseCategory';
import { filterExpenses } from '../../lib/expenseStats';
import { addExpense, createTrip } from '../../store/tripOps';
import { tripSchema } from '../../types/tripSchema';
import { EXPENSE_CATEGORY_LABEL } from './categories';

describe('#74 · a category from a newer build draws as "Khác"', () => {
  it('known categories pass through, an unknown one falls back to other', () => {
    expect(knownCategory('food')).toBe('food');
    expect(knownCategory('stay')).toBe('stay');
    expect(knownCategory('rental_car')).toBe('other');
    expect(knownCategory('toString')).toBe('other');
  });

  it('filtering by "Khác" also finds the entries drawn as Khác', () => {
    const expenses = [
      {
        id: 'a',
        date: '2026-01-01',
        amount: 1,
        category: 'other',
        paymentMethod: 'cash',
        createdAt: '',
      },
      {
        id: 'b',
        date: '2026-01-01',
        amount: 2,
        category: 'insurance',
        paymentMethod: 'cash',
        createdAt: '',
      },
    ] as never as Parameters<typeof filterExpenses>[0];
    expect(filterExpenses(expenses, { category: 'other' }).map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('the category list is one list: labels, the draw fallback and the schema agree', () => {
    expect([...EXPENSE_CATEGORY_KEYS].sort()).toEqual(Object.keys(EXPENSE_CATEGORY_LABEL).sort());
    for (const c of EXPENSE_CATEGORY_KEYS) {
      const trip = addExpense(
        createTrip({ name: 'Thử', startDate: '2026-01-01', endDate: '2026-01-02' }),
        { date: '2026-01-01', amount: 1000, category: c, paymentMethod: 'cash' },
      );
      expect(tripSchema.safeParse(trip).success).toBe(true);
    }
  });
});

describe('#74 · a payment method from a newer build is not summed into NaN', () => {
  it('byPaymentMethod skips it and the label reads "Khác"', async () => {
    const { byPaymentMethod } = await import('../../lib/expenseStats');
    const { paymentMethodLabel } = await import('./categories');
    const rows = [
      {
        id: 'a',
        date: '2026-01-01',
        amount: 5,
        category: 'food',
        paymentMethod: 'cash',
        createdAt: '',
      },
      {
        id: 'b',
        date: '2026-01-01',
        amount: 7,
        category: 'food',
        paymentMethod: 'wallet',
        createdAt: '',
      },
    ] as never as Parameters<typeof byPaymentMethod>[0];
    expect(byPaymentMethod(rows)).toEqual({ cash: 5, transfer: 0, card: 0 });
    expect(paymentMethodLabel('wallet')).toBe('Khác');
    expect(paymentMethodLabel('cash')).toBe('Tiền mặt');
  });
});
