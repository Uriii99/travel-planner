// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

// Day headers are found by their data-day (the date chips carry the same text).
const dayHeader = (iso: string) =>
  document.querySelector<HTMLElement>(`button[data-day="${iso}"]`)!;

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
    expect(dayHeader('2026-12-22')).toBeNull();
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

  it('entries outside the trip range sit in one folded "Ngoài ngày chuyến đi" section with its total', () => {
    setToday('2026-12-08');
    render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
    // Named apart from the "Ngoài kế hoạch" group, which leaves fixed costs out (review PR #70).
    const section = screen.getByRole('button', { name: /^Ngoài ngày chuyến đi.*khoản/ });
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
    expect(screen.getByText(/1\.500\.000đ ngoài ngày chuyến đi/)).toBeDefined();
  });
});

// Review PR #70: "Xem" must find its row even in a day / block the user folded.
describe('"Xem" into a folded day', () => {
  const flushTimers = () => act(async () => await new Promise((r) => setTimeout(r, 0)));
  const row = (id: string) => document.querySelector(`[data-reveal-id="${id}"]`);

  it('a day the user folded opens again for the reveal (once)', async () => {
    setToday('2026-12-23');
    const t = trip(EXPENSES);
    const view = render(<ExpensesView trip={t} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(dayHeader('2026-12-23')); // folds today, a user choice
    expect(row('b')).toBeNull();
    const reveal = { tab: 'expenses', id: 'b' };
    view.rerender(<ExpensesView trip={t} onAdd={() => {}} onEdit={() => {}} reveal={reveal} />);
    await flushTimers();
    expect(row('b')).not.toBeNull();
    // Folded again by hand while the same reveal is still set: stays folded.
    fireEvent.click(dayHeader('2026-12-23'));
    await flushTimers();
    expect(row('b')).toBeNull();
  });

  it('the "Ngoài ngày chuyến đi" block the user closed opens again for the reveal', async () => {
    setToday('2026-12-23');
    const t = trip(EXPENSES);
    const view = render(<ExpensesView trip={t} onAdd={() => {}} onEdit={() => {}} />);
    const block = () => screen.getByRole('button', { name: /^Ngoài ngày chuyến đi.*khoản/ });
    fireEvent.click(block()); // open
    fireEvent.click(block()); // closed again: a user choice
    expect(screen.queryByText('Cọc cruise')).toBeNull();
    view.rerender(
      <ExpensesView
        trip={t}
        onAdd={() => {}}
        onEdit={() => {}}
        reveal={{ tab: 'expenses', id: 'c' }}
      />,
    );
    await flushTimers();
    expect(screen.getByText('Cọc cruise')).toBeDefined();
  });

  it('an auto reveal leaves the fold alone', async () => {
    setToday('2026-12-23');
    const t = trip(EXPENSES);
    const view = render(<ExpensesView trip={t} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(dayHeader('2026-12-23'));
    view.rerender(
      <ExpensesView
        trip={t}
        onAdd={() => {}}
        onEdit={() => {}}
        reveal={{ tab: 'expenses', id: 'b', auto: true }}
      />,
    );
    await flushTimers();
    expect(row('b')).toBeNull();
  });
});

// Review PR #70: like the report, the list follows the clock with the tab left open.
it('past midnight the open day moves to the new today without any other render', () => {
  setToday('2026-12-22');
  render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
  expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('true');
  expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('false');
  vi.setSystemTime(new Date('2026-12-23T00:05:00+07:00'));
  act(() => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(dayHeader('2026-12-23').getAttribute('aria-expanded')).toBe('true');
  expect(dayHeader('2026-12-22').getAttribute('aria-expanded')).toBe('false');
});

// Review PR #70.
it('"Thu gọn tất cả" folds the outside days too and keeps no stale choice', () => {
  setToday('2026-12-23');
  render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: /^Ngoài ngày chuyến đi.*khoản/ }));
  expect(dayHeader('2026-12-19').getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
  fireEvent.click(screen.getByRole('button', { name: 'Thu gọn tất cả' }));
  for (const d of ['2026-12-22', '2026-12-23'])
    expect(dayHeader(d).getAttribute('aria-expanded')).toBe('false');
  // The block closes too; opened again, its day is folded — no stale "open" choice left.
  const block = screen.getByRole('button', { name: /^Ngoài ngày chuyến đi.*khoản/ });
  expect(block.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(block);
  expect(dayHeader('2026-12-19').getAttribute('aria-expanded')).toBe('false');
});

it('a folded day header points at no panel; an open one at its rows', () => {
  setToday('2026-12-23');
  render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
  expect(dayHeader('2026-12-22').hasAttribute('aria-controls')).toBe(false);
  const open = dayHeader('2026-12-23');
  expect(document.getElementById(open.getAttribute('aria-controls')!)).not.toBeNull();
});

// Review PR #70 round 3: "tất cả" includes the "Ngoài ngày chuyến đi" block itself.
it('"Mở tất cả" opens the outside block too; shown even with only out-of-trip days', () => {
  setToday('2026-12-23');
  const view = render(<ExpensesView trip={trip(EXPENSES)} onAdd={() => {}} onEdit={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
  expect(screen.getByText('Cọc cruise')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Thu gọn tất cả' }));
  expect(screen.queryByText('Cọc cruise')).toBeNull();
  view.unmount();
  setToday('2026-12-10'); // before the trip, only a deposit dated before it
  render(<ExpensesView trip={trip([EXPENSES[2]!])} onAdd={() => {}} onEdit={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
  expect(screen.getByText('Cọc cruise')).toBeDefined();
});
