// @vitest-environment jsdom
/** Review PR #75 (#74): an expense category from a newer build reads "Khác" everywhere. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { todayInVietnam } from '../../lib/dates';
import { expensesCsv } from '../../lib/expenseReport';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Expense, Trip } from '../../types/trip';
import { ExpensesView } from './ExpensesView';

afterEach(cleanup);

const today = todayInVietnam();
const future = (over: Partial<Expense>): Expense =>
  ({
    id: 'x1',
    date: today,
    amount: 100000,
    category: 'rental_car',
    paymentMethod: 'cash',
    createdAt: `${today}T10:00:00.000Z`,
    ...over,
  }) as unknown as Expense;

function trip(expenses: Expense[]): Trip {
  const t = { ...createTrip({ name: 'Đà Lạt', startDate: today, endDate: today }), expenses };
  useTrips.setState({ trips: [t], hydrated: true });
  return t;
}

describe('unknown expense category reads "Khác"', () => {
  it('in the list title and meta line', () => {
    const t = trip([future({}), future({ id: 'x2', note: 'Xe điện' })]);
    render(<ExpensesView trip={t} onAdd={() => {}} onEdit={() => {}} />);
    const titles = screen.getAllByTestId('expense-title').map((p) => p.textContent);
    expect(titles).toContain('Khác');
    expect(document.body.textContent).not.toContain('undefined');
  });

  it('in the CSV', () => {
    expect(expensesCsv(trip([future({})]), today)).not.toContain('undefined');
  });
});
