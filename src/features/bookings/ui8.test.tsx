// @vitest-environment jsdom
/**
 * Sau phase-8: undo-on-delete for expenses and bookings (no more confirm dialog — delete
 * happens at once, "Hoàn tác" in the toast puts the item back at its old spot), and the
 * first-sync skeleton on the trips list (skeleton cards while the initial pull runs, the
 * empty state only once the server has answered). All data invented.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../store/toast';
import { createTrip, restoreBooking, restoreExpense } from '../../store/tripOps';
import { LIMITS } from '../../types/limits';
import { TripPage } from '../itinerary/TripPage';
import { ImportSteps } from '../import/ImportSteps';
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
  useSync.setState({
    pulling: false,
    pulled: false,
    pullFailed: false,
    unfetched: [],
    mustUpdate: false,
    online: true,
    lastError: false,
  });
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

describe('review PR #55', () => {
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 10)));

  it('undo never pushes a refilled list past its cap — and says why', () => {
    seed({ bookings: [booking({ id: 'b1', title: 'Khách sạn' })] });
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa Khách sạn' }));
    const undo = useToast.getState().toast!.undo!;
    // the list fills up again before the undo
    act(() => {
      // braces: a persisted store's setState returns a promise — act() must not get it
      void useTrips.setState((st) => ({
        trips: st.trips.map((t) => ({
          ...t,
          bookings: Array.from({ length: LIMITS.bookings }, (_, i) =>
            booking({ id: `x${i}`, title: `Vé ${i}` }),
          ),
        })),
      }));
    });
    act(() => {
      undo();
    });
    expect(stored().bookings).toHaveLength(LIMITS.bookings);
    expect(useToast.getState().toast?.message).toContain('Không hoàn tác được');
  });

  it('the ops refuse at the cap (expenses and bookings)', () => {
    const t = seed({
      expenses: Array.from({ length: LIMITS.expenses }, (_, i) =>
        exp({ id: `e${i}`, amount: 1000 }),
      ),
      bookings: Array.from({ length: LIMITS.bookings }, (_, i) =>
        booking({ id: `b${i}`, title: `Vé ${i}` }),
      ),
    });
    expect(restoreExpense(t, 0, exp({ id: 'new', amount: 1 }))).toBe(t);
    expect(restoreBooking(t, booking({ id: 'new', title: 'Mới' }))).toBe(t);
  });

  it('two deletes in a row share one undo that brings both back (expenses)', () => {
    seed({
      expenses: [
        exp({ id: 'e1', amount: 40_000, note: 'Cà phê' }),
        exp({ id: 'e2', amount: 60_000, note: 'Bánh xèo' }),
        exp({ id: 'e3', amount: 20_000, note: 'Nước mía' }),
      ],
    });
    render(<LiveExpenses />);
    const before = stored().expenses.map((e) => e.id);
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa khoản chi' })[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa khoản chi' })[0]!);
    expect(stored().expenses).toHaveLength(1);
    const toast = useToast.getState().toast!;
    expect(toast.message).toBe('Đã xóa 2 khoản chi');
    act(() => {
      toast.undo!();
    });
    expect(stored().expenses.map((e) => e.id)).toEqual(before); // same order as before
  });

  it('two deletes in a row share one undo (bookings)', () => {
    seed({
      bookings: [
        booking({ id: 'b1', title: 'Khách sạn' }),
        booking({ id: 'b2', title: 'Vé tàu', start: '2026-08-10T06:00' }),
      ],
    });
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa Khách sạn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa Vé tàu' }));
    const toast = useToast.getState().toast!;
    expect(toast.message).toBe('Đã xóa 2 đặt chỗ');
    act(() => {
      toast.undo!();
    });
    expect(
      stored()
        .bookings.map((b) => b.id)
        .sort(),
    ).toEqual(['b1', 'b2']);
  });

  it('a delete after the toast is gone starts a fresh undo (no merge with an old batch)', () => {
    seed({
      expenses: [
        exp({ id: 'e1', amount: 40_000, note: 'Cà phê' }),
        exp({ id: 'e2', amount: 60_000, note: 'Bánh xèo' }),
      ],
    });
    render(<LiveExpenses />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa khoản chi' })[0]!);
    act(() => {
      dismissToast();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xóa khoản chi' }));
    expect(useToast.getState().toast!.message).not.toContain('2 khoản chi');
  });

  it('deleting the last upcoming booking with "Đã qua" collapsed: focus goes to a card on screen, else "Thêm đặt chỗ"', async () => {
    seed({
      bookings: [
        booking({ id: 'a', title: 'Khách sạn', start: '2026-08-09T14:00' }),
        booking({ id: 'b', title: 'Vé tàu', start: '2026-08-10T06:00' }),
        booking({ id: 'old', title: 'Xe khách', start: '2026-08-08T06:00' }),
      ],
    });
    render(<LiveBookings />);
    expect(screen.queryByText('Xe khách')).toBeNull(); // collapsed
    // the next card in line is the collapsed past one — skip it, take the previous card
    fireEvent.click(screen.getByRole('button', { name: 'Xóa Vé tàu' }));
    await tick();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Xóa Khách sạn' }));
    // no rendered neighbour left at all: the add button, never <body>
    fireEvent.click(screen.getByRole('button', { name: 'Xóa Khách sạn' }));
    await tick();
    expect(document.activeElement?.hasAttribute('data-add-booking')).toBe(true);
  });

  it('opening a trip link during the first sync shows the loading shape, not a 404', () => {
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: true });
    render(<TripPage id="not-here-yet" />);
    expect(screen.getByTestId('start-skeleton')).toBeDefined();
    expect(screen.queryByText('Không tìm thấy kế hoạch này.')).toBeNull();
    cleanup();
    useSync.setState({ pulling: false });
    render(<TripPage id="not-here-yet" />);
    expect(screen.queryByText('Không tìm thấy kế hoạch này.')).toBeNull();
  });

  // Review PR #70: before the first pull has FINISHED (sync not started yet — a child's
  // effect runs before App's startSync —, a follower tab not told yet) the link waits.
  it('a trip link before the first pull is done waits instead of leaving for the list', () => {
    window.history.replaceState(null, '', '/trip/not-here-yet');
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({
      pulling: false,
      pulled: false,
      pullFailed: false,
      online: true,
      lastError: false,
    });
    render(<TripPage id="not-here-yet" />);
    expect(window.location.pathname).toBe('/trip/not-here-yet');
    expect(useToast.getState().toast).toBeNull();
    expect(screen.getByTestId('start-skeleton')).toBeDefined();
    // The pull finishes and the trip is in: it opens, no redirect.
    act(() => {
      useTrips.setState({
        trips: [
          {
            ...createTrip({ name: 'Đà Lạt', startDate: '2026-01-15', endDate: '2026-01-18' }),
            id: 'not-here-yet',
          },
        ],
      });
      useSync.setState({ pulled: true });
    });
    expect(window.location.pathname).toBe('/trip/not-here-yet');
    expect(screen.queryByTestId('start-skeleton')).toBeNull();
    window.history.replaceState(null, '', '/');
  });

  it('a failed first pull or no network says so, not that the trip is gone', () => {
    window.history.replaceState(null, '', '/trip/not-here-yet');
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: false, pulled: false, online: false, lastError: false });
    render(<TripPage id="not-here-yet" />);
    expect(window.location.pathname).toBe('/trip/not-here-yet');
    expect(
      screen.getByText('Chưa tải được kế hoạch này — kiểm tra kết nối mạng rồi thử lại.'),
    ).toBeDefined();
    cleanup();
    useSync.setState({ online: true, lastError: true });
    render(<TripPage id="not-here-yet" />);
    expect(screen.getByText(/Chưa tải được kế hoạch này/)).toBeDefined();
    cleanup();
    // A follower tab: only told by the leader that its pull failed.
    useSync.setState({ lastError: false, pullFailed: true });
    render(<TripPage id="not-here-yet" />);
    expect(screen.getByText(/Chưa tải được kế hoạch này/)).toBeDefined();
    expect(useToast.getState().toast).toBeNull();
    useSync.setState({ lastError: false });
    window.history.replaceState(null, '', '/');
  });

  // Review PR #75: the server refused this build (426) — say so, not "check the network".
  it('a trip that could not load because the app is outdated says to update', () => {
    window.history.replaceState(null, '', '/trip/not-here-yet');
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: false, pulled: false, pullFailed: true, mustUpdate: true });
    render(<TripPage id="not-here-yet" />);
    expect(screen.getByText(/Cần cập nhật ứng dụng để tải kế hoạch này/)).toBeDefined();
    expect(screen.queryByText(/kiểm tra kết nối mạng/)).toBeNull();
    window.history.replaceState(null, '', '/');
  });

  // Review PR #75: the first pull is done but a later push was refused (426): the trip may be
  // on another device, so "not found" would hide the update. No toast, no redirect.
  it('a trip link while the app is outdated shows the update message, no "not found" redirect', async () => {
    window.history.replaceState(null, '', '/trip/not-here-yet');
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: false, pulled: true, mustUpdate: true });
    render(<TripPage id="not-here-yet" />);
    expect(screen.getByText(/Cần cập nhật ứng dụng để tải kế hoạch này/)).toBeDefined();
    await new Promise((r) => setTimeout(r, 50));
    expect(window.location.pathname).toBe('/trip/not-here-yet');
    expect(useToast.getState().toast).toBeNull();
    useSync.setState({ mustUpdate: false });
    window.history.replaceState(null, '', '/');
  });

  // Review PR #70 round 4: the server listed it, only fetching it failed — not gone.
  it('a trip the pull could not fetch says it could not load, no redirect', () => {
    window.history.replaceState(null, '', '/trip/not-here-yet');
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: false, pulled: true, unfetched: ['not-here-yet'] });
    render(<TripPage id="not-here-yet" />);
    expect(window.location.pathname).toBe('/trip/not-here-yet');
    expect(screen.getByText(/Chưa tải được kế hoạch này/)).toBeDefined();
    expect(useToast.getState().toast).toBeNull();
    window.history.replaceState(null, '', '/');
  });

  it('a trip link that is not on this account once the first sync is done goes to the list (#66)', async () => {
    window.history.replaceState(null, '', '/trip/not-here-yet');
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: false, pulled: true });
    render(<TripPage id="not-here-yet" />);
    // A fresh pull runs first (review PR #70 round 6): the redirect comes after it.
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.queryByText('Không tìm thấy kế hoạch này.')).toBeNull();
    expect(useToast.getState().toast?.message).toBe(
      'Không tìm thấy kế hoạch này trên tài khoản của bạn',
    );
    window.history.replaceState(null, '', '/');
  });

  it('import steps tell screen readers the step number and which are done', () => {
    render(<ImportSteps current="preview" hasColumns onGo={() => {}} />);
    const list = screen.getByRole('list', { name: 'Các bước nhập' });
    expect(list.textContent).toContain('Bước 3: Xem trước');
    // a done step: its button keeps the action name, the hidden text says done
    expect(within(list).getByRole('button', { name: 'Quay lại bước Nguồn' })).toBeDefined();
    expect(list.textContent).toContain('Bước 1: Nguồn (xong)');
  });
});
