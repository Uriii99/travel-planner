// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Expense, Trip } from '../../types/trip';
import { ExpensesView } from './ExpensesView';

// Trip 20/12 → 29/12/2026. "Today" is simulated: the app reads the Vietnam date from `new Date()`.
const exp = (patch: Partial<Expense>): Expense => ({
  id: 'x',
  date: '2026-12-22',
  amount: 100_000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...patch,
});

function trip(expenses: Expense[]): Trip {
  return {
    ...createTrip({ name: 'Hà Nội', startDate: '2026-12-20', endDate: '2026-12-29' }),
    expenses,
  };
}

const EXPENSES = [
  exp({ id: 'a', date: '2026-12-22', amount: 200_000, note: 'Bún chả' }),
  exp({ id: 'b', date: '2026-12-23', amount: 300_000, note: 'Cáp treo', category: 'ticket' }),
  exp({
    id: 'c',
    date: '2026-12-19',
    amount: 1_500_000,
    note: 'Cọc cruise',
    paymentMethod: 'transfer',
  }),
];

function setToday(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${iso}T09:00:00+07:00`) });
}

beforeEach(() => {
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// Day headers are found by their stable aria-controls id (the date chips carry the same text).
const dayHeader = (iso: string) =>
  document.querySelector<HTMLElement>(`button[aria-controls="day-${iso}"]`)!;

describe('#69: expense list folds by trip phase', () => {
  it('during the trip only today is open; other days are folded to their header', () => {
    setToday('2026-12-23');
    const t = trip(EXPENSES);
    render(<ExpensesView trip={t} onAdd={() => {}} onEdit={() => {}} />);
    expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Cáp treo')).toBeDefined();
    expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Bún chả')).toBeNull();
  });

  it('before the trip every day is folded', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('false');
    expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Bún chả')).toBeNull();
  });

  it('a folded header still shows the item count and day total', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    const header = dayHeader('2026-12-22');
    expect(within(header).getByText('1 khoản')).toBeDefined();
    expect(within(header).getByText('200.000đ')).toBeDefined();
  });

  it('clicking a header toggles that day only', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(dayHeader('2026-12-22'));
    expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Bún chả')).toBeDefined();
    expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('false');
  });

  it('"Mở tất cả" opens every in-trip day, then "Thu gọn tất cả" folds them again', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('true');
    expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn tất cả' }));
    expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('false');
  });

  it('an active filter opens the days that match it', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vé tham quan' }));
    expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Cáp treo')).toBeDefined();
    expect(document.querySelector('button[aria-controls="day-2026-12-22"]')).toBeNull();
  });
});

describe('#69: today and out-of-plan entries', () => {
  it('during the trip, a today with no expenses still shows an add button for that date', () => {
    setToday('2026-12-24');
    const onAdd = vi.fn();
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={onAdd} onEdit={() => {}} />);
    expect(dayHeader('2026-12-24').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Chưa có khoản chi hôm nay')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm chi tiêu' }));
    expect(onAdd).toHaveBeenCalledWith('2026-12-24');
  });

  it('entries outside the trip range sit in one folded "Ngoài kế hoạch" section with its total', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    // Not the "Nhóm" filter chip of the same name: the section counts its entries.
    const section = screen.getByRole('button', { name: /Ngoài kế hoạch.*khoản/ });
    expect(section.getAttribute('aria-expanded')).toBe('false');
    expect(within(section).getByText('1 khoản')).toBeDefined();
    expect(within(section).getByText('1.500.000đ')).toBeDefined();
    expect(screen.queryByText('Cọc cruise')).toBeNull();
    fireEvent.click(section);
    expect(screen.getByText('Cọc cruise')).toBeDefined();
  });

  it('the summary line splits the total into in-trip and outside-plan parts', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    expect(screen.getByText(/500\.000đ trong chuyến/)).toBeDefined();
    expect(screen.getByText(/1\.500\.000đ ngoài kế hoạch/)).toBeDefined();
  });
});
