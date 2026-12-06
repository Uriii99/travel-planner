// @vitest-environment jsdom
/**
 * Sau phase-8: undo-on-delete for expenses and bookings (no more confirm dialog — delete
 * happens at once, "Hoàn tác" in the toast puts the item back at its old spot), and the
 * first-sync skeleton on the trips list (skeleton cards while the initial pull runs, the
 * empty state only once the server has answered). All data invented.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../store/toast';
import { createTrip } from '../../store/tripOps';
import { useSync } from '../../store/sync';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, Expense, Trip } from '../../types/trip';
import { BookingsView } from './BookingsView';
import { ExpensesView } from '../expenses/ExpensesView';
import { TripsPage } from '../trips/TripsPage';

const NOW = new Date('2026-08-09T07:35:00+07:00'); // day 2 of an 08–10/08 trip

const exp = (over: Partial<Expense> & { id: string; amount: number }): Expense => ({
  date: '2026-08-09',
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-08-09T00:00:00.000Z',
  ...over,
});

const booking = (over: Partial<Booking> & { id: string; title: string }): Booking => ({
  type: 'hotel',
  start: '2026-08-09T14:00',
  ...over,
});

function seed(patch: Partial<Trip> = {}): Trip {
  const trip = {
    ...createTrip({ name: 'Quy Nhơn', startDate: '2026-08-08', endDate: '2026-08-10' }),
    ...patch,
  };
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}
const stored = (): Trip => useTrips.getState().trips[0]!;

/** Re-renders from the store, like TripPage does. */
function LiveExpenses() {
  const trip = useTrips((s) => s.trips[0]!);
  return <ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />;
}
function LiveBookings() {
  const trip = useTrips((s) => s.trips[0]!);
  return <BookingsView trip={trip} />;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  stubMatchMedia(false);
  stubDialog();
  localStorage.clear();
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(() => {
  cleanup();
  dismissToast();
  useSync.setState({ pulling: false });
  vi.useRealTimers();
});

describe('undo-on-delete — expenses', () => {
  it('row "Xóa" deletes at once (no confirm dialog) and the toast undo restores in place', () => {
    seed({
      expenses: [
        exp({ id: 'e1', amount: 40_000, note: 'Cà phê sáng' }),
        exp({ id: 'e2', amount: 60_000, note: 'Bánh xèo' }),
      ],
    });
    render(<LiveExpenses />);
    expect(screen.getByText('Cà phê sáng')).toBeDefined();

    const rows = screen.getAllByRole('button', { name: 'Xóa khoản chi' });
    fireEvent.click(rows[1]!); // "Bánh xèo" — newest first: e2 renders before e1? order by createdAt desc

    // Gone immediately — and NO confirmation dialog ever appeared.
    expect(stored().expenses).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();

    const toast = useToast.getState().toast!;
    expect(toast.message).toContain('Bánh xèo');
    expect(toast.undo).toBeTypeOf('function');

    act(() => {
      toast.undo!();
    });
    expect(stored().expenses).toHaveLength(2);
    // Back at its old index (position 1 in the store — where it was before the delete).
    expect(stored().expenses[1]!.id).toBe('e2');
    expect(stored().expenses[1]!.note).toBe('Bánh xèo');
  });

  it('undo is a no-op when the expense is already back (double undo)', () => {
    seed({ expenses: [exp({ id: 'e1', amount: 40_000, note: 'Cà phê' })] });
    render(<LiveExpenses />);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa khoản chi' }));
    const undo = useToast.getState().toast!.undo!;
    act(() => {
      undo();
    });
    act(() => {
      undo();
    });
    expect(stored().expenses).toHaveLength(1);
  });
});

describe('undo-on-delete — bookings', () => {
  it('card "Xóa" deletes at once (no confirm dialog) and the toast undo restores it', () => {
    seed({ bookings: [booking({ id: 'b1', title: 'Khách sạn Biển Xanh' })] });
    render(<LiveBookings />);
    expect(screen.getByText('Khách sạn Biển Xanh')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Xóa Khách sạn Biển Xanh' }));
    expect(stored().bookings).toHaveLength(0);
    expect(screen.queryByRole('dialog')).toBeNull();

    const toast = useToast.getState().toast!;
    expect(toast.message).toContain('Khách sạn Biển Xanh');
    act(() => {
      toast.undo!();
    });
    expect(stored().bookings).toHaveLength(1);
    expect(stored().bookings[0]!.title).toBe('Khách sạn Biển Xanh');
    expect(screen.getByText('Khách sạn Biển Xanh')).toBeDefined();
  });
});

describe('first-sync skeleton — trips list', () => {
  it('empty store + pull in flight: skeleton cards, NOT the empty state', () => {
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: true });
    render(<TripsPage />);
    expect(screen.getByTestId('trips-sync-skeleton')).toBeDefined();
    expect(screen.getByText('Đang tải dữ liệu…')).toBeDefined();
    expect(screen.queryByText('Chưa có kế hoạch nào')).toBeNull();
  });

  it('pull finished with an empty account: the empty state appears as before', () => {
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: false });
    render(<TripsPage />);
    expect(screen.queryByTestId('trips-sync-skeleton')).toBeNull();
    expect(screen.getByText('Chưa có kế hoạch nào')).toBeDefined();
  });
});
