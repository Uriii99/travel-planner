// @vitest-environment jsdom
/**
 * Review PR #55 (branch phase-8-ui7, round after the bookings-in-timeline commit):
 * popup offset per anchor, honest "Ghi chi" toasts + undo, the Bookings-tab cap toast,
 * Escape in the checklist note editor, and a closed Dialog forgetting its opener.
 * All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '../../components/Dialog';
import { dismissToast, showToast, useToast } from '../../store/toast';
import { useSync } from '../../store/sync';
import { useAuth } from '../../store/auth';
import { createTrip, rekeyTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import { LIMITS } from '../../types/limits';
import type { Booking, Expense, Trip } from '../../types/trip';
import { ChecklistView } from '../checklist/ChecklistView';
import { ActivityTable } from '../itinerary/ActivityTable';
import { TripPage } from '../itinerary/TripPage';
import { BudgetReport } from '../expenses/BudgetReport';
import { TripsPage } from '../trips/TripsPage';
import { popupOffset } from '../map/spiderfy';
import { bookingExpenseAction } from './bookingExpense';
import { bookingEventsOn } from './bookingTimeline';
import { BookingsView } from './BookingsView';

vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

const NOW = new Date('2026-08-01T09:00:00+07:00'); // before an 08–10/08 trip

const HOTEL: Booking = {
  id: 'h1',
  type: 'hotel',
  title: 'Mường Thanh',
  start: '2026-08-08T14:00',
  cost: 1_200_000,
};
const exp = (i: number): Expense => ({
  id: `e${i}`,
  date: '2026-08-08',
  amount: 1000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-08-01T00:00:00.000Z',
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
const update = (fn: (t: Trip) => Trip) => {
  void useTrips.getState().updateTrip(stored().id, fn);
};
const toast = () => useToast.getState().toast;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  stubMatchMedia(false);
  stubDialog();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
});

describe('map popup offset (finding 1)', () => {
  it('a single marker gets MapLibre’s own per-anchor defaults for offset 18', () => {
    const o = popupOffset([0, 0]);
    expect(o.top).toEqual([0, 18]); // opens BELOW the marker: pushed down, clear of it
    expect(o.bottom).toEqual([0, -18]); // opens above: pushed up
    expect(o.left).toEqual([18, 0]);
    expect(o['top-left']).toEqual([13, 13]);
    expect(o.center).toEqual([0, 0]);
  });

  it('a fanned-out marker shifts every anchor by its own displacement', () => {
    const o = popupOffset([0, -22]); // the top member of a spiderfied pair
    expect(o.top).toEqual([0, -4]);
    expect(o.bottom).toEqual([0, -40]);
    expect(o.right).toEqual([-18, -22]);
  });
});

describe('"Ghi chi" from a booking toast (findings 2 + 5)', () => {
  it('success: logs once and the new toast can undo exactly that expense', () => {
    seed({ bookings: [HOTEL] });
    act(() => bookingExpenseAction(update, 'h1', 1_200_000, 'Mường Thanh').onClick());
    expect(stored().expenses).toHaveLength(1);
    expect(stored().expenses[0]!.bookingId).toBe('h1');
    expect(toast()!.message).toMatch(/^Đã ghi chi 1\.200\.000/);
    act(() => {
      toast()!.undo!();
    });
    expect(stored().expenses).toHaveLength(0);
  });

  it('expense list full: no false "Đã ghi chi", says why', () => {
    const full = Array.from({ length: LIMITS.expenses }, (_, i) => exp(i));
    seed({ bookings: [HOTEL], expenses: full });
    act(() => bookingExpenseAction(update, 'h1', 1_200_000, 'Mường Thanh').onClick());
    expect(stored().expenses).toHaveLength(LIMITS.expenses);
    expect(toast()!.message).toBe('Không ghi được — đã đủ số khoản chi tối đa');
    expect(toast()!.undo).toBeUndefined();
  });

  it('booking deleted meanwhile, or already logged: matching message, nothing added', () => {
    seed({ bookings: [] });
    act(() => bookingExpenseAction(update, 'h1', 1_200_000, 'Mường Thanh').onClick());
    expect(toast()!.message).toBe('Không ghi được — đặt chỗ này đã bị xóa');
    seed({ bookings: [HOTEL], expenses: [{ ...exp(1), bookingId: 'h1' }] });
    act(() => bookingExpenseAction(update, 'h1', 1_200_000, 'Mường Thanh').onClick());
    expect(stored().expenses).toHaveLength(1);
    expect(toast()!.message).toBe('Khoản chi của đặt chỗ này đã được ghi rồi');
  });
});

function LiveBookings() {
  const trip = useTrips((s) => s.trips[0]!);
  return <BookingsView trip={trip} />;
}

describe('Bookings tab add when the cap fills meanwhile (finding 3)', () => {
  it('says so instead of closing silently', () => {
    const many = Array.from({ length: LIMITS.bookings - 1 }, (_, i): Booking => ({
      ...HOTEL,
      id: `b${i}`,
      cost: undefined,
    }));
    seed({ bookings: many });
    render(<LiveBookings />);
    fireEvent.click(screen.getAllByRole('button', { name: /Thêm đặt chỗ/ })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Tên/), { target: { value: 'Xe đón' } });
    // another device fills the last slot while the form is open
    act(() => {
      void useTrips.setState({
        trips: [{ ...stored(), bookings: [...stored().bookings, { ...HOTEL, id: 'late' }] }],
      });
    });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    });
    expect(stored().bookings).toHaveLength(LIMITS.bookings);
    expect(toast()!.message).toBe('Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới');
    // Renders ~500 booking cards: well over the 5 s default when the full suite runs in
    // parallel on a busy machine.
  }, 20_000);
});

function LiveChecklist() {
  const trip = useTrips((s) => s.trips[0]!);
  return <ChecklistView trip={trip} />;
}

describe('checklist note editor (finding 4)', () => {
  it('Escape cancels even when the input blurs before React drops its old handler', () => {
    seed({ checklist: [{ id: 'c1', text: 'Ô dù', note: 'loại gấp gọn', checked: false }] });
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú Ô dù' }));
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    fireEvent.change(input, { target: { value: 'abc' } });
    // One batch: Escape, then the blur a browser fires while removing the focused input —
    // the blur still runs the render-time saveNote closure that holds 'abc'.
    act(() => {
      fireEvent.keyDown(input, { key: 'Escape' });
      fireEvent.blur(input);
    });
    expect(stored().checklist[0]!.note).toBe('loại gấp gọn');
    expect(screen.queryByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' })).toBeNull();
    // the next edit saves normally again
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú Ô dù' }));
    const again = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    fireEvent.change(again, { target: { value: 'màu đen' } });
    fireEvent.blur(again);
    expect(stored().checklist[0]!.note).toBe('màu đen');
  });
});

describe('Dialog closed normally (finding 6)', () => {
  function Asker({ onDone }: { onDone?: () => void }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Mở
        </button>
        <Dialog
          open={open}
          onClose={() => {
            setOpen(false);
            onDone?.();
          }}
          title="Hỏi"
        >
          <button type="button" onClick={() => setOpen(false)}>
            Xong
          </button>
        </Dialog>
      </>
    );
  }

  it('forgets its opener, so unmounting later never pulls focus back to it', () => {
    // The opener lives OUTSIDE the dialog's component: it stays on the page when the
    // view holding the (closed, still mounted) dialog goes away.
    const outside = document.createElement('button');
    outside.textContent = 'Mở ngoài';
    document.body.append(outside);
    const { rerender } = render(<Asker />);
    outside.focus();
    // open via the inner trigger while focus sits on the outside button
    act(() => {
      screen.getByRole('button', { name: 'Mở' }).click();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));
    // later on: focus fell to <body> (e.g. after a delete), then the view goes away
    (document.activeElement as HTMLElement | null)?.blur();
    const spy = vi.spyOn(outside, 'focus');
    rerender(<></>);
    expect(spy).not.toHaveBeenCalled();
    outside.remove();
  });
});

describe('review PR #55, round 3', () => {
  it('table view: the booking row carries the scroll target and shows the map selection', () => {
    const hotel: Booking = { ...HOTEL, end: '2026-08-10T11:00' };
    render(
      <ActivityTable
        activities={[]}
        events={bookingEventsOn([hotel], '2026-08-08')}
        dayIndex={0}
        selectedId="bk-h1"
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
    const row = document.getElementById('row-bk-h1')!;
    expect(row).not.toBeNull();
    expect(row.hasAttribute('data-booking-row')).toBe(true);
    expect(row.className).toContain('bg-brand-50');
  });

  it('the note button closes its open editor (mouse/tap) instead of reopening it', () => {
    seed({ checklist: [{ id: 'c1', text: 'Ô dù', checked: false }] });
    render(<LiveChecklist />);
    const btn = screen.getByRole('button', { name: 'Ghi chú cho Ô dù' });
    fireEvent.click(btn);
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    fireEvent.change(input, { target: { value: 'loại gấp' } });
    // the press must not take focus away from the input (that blur would save + close
    // first, and the click would then reopen the editor)
    expect(fireEvent.mouseDown(btn)).toBe(false);
    fireEvent.click(btn);
    expect(screen.queryByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' })).toBeNull();
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(stored().checklist[0]!.note).toBe('loại gấp');
  });

  it('Enter saves once, even when the removed input blurs afterwards', () => {
    seed({ checklist: [{ id: 'c1', text: 'Ô dù', checked: false }] });
    const real = useTrips.getState().updateTrip;
    const spy = vi.fn(real);
    useTrips.setState({ updateTrip: spy });
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: 'Ghi chú cho Ô dù' }));
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    fireEvent.change(input, { target: { value: 'màu đen' } });
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.blur(input); // the late blur, still running the old closure
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(stored().checklist[0]!.note).toBe('màu đen');
    useTrips.setState({ updateTrip: real });
  });

  it('rekeyTrip remaps an expense’s booking link to the booking’s new id', () => {
    const trip = seed({
      bookings: [HOTEL],
      expenses: [{ ...exp(1), bookingId: 'h1' }, exp(2)],
    });
    const copy = rekeyTrip(trip);
    const newHotelId = copy.bookings[0]!.id;
    expect(newHotelId).not.toBe('h1');
    expect(copy.expenses[0]!.bookingId).toBe(newHotelId);
    expect(copy.expenses[1]!.bookingId).toBeUndefined();
  });

  it('Bookings tab: adding a priced booking can be undone from its toast', () => {
    seed();
    render(<LiveBookings />);
    fireEvent.click(screen.getAllByRole('button', { name: /Thêm đặt chỗ/ })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Tên/), { target: { value: 'Xe đón' } });
    fireEvent.change(within(dialog).getByLabelText(/Giá/), { target: { value: '300k' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    });
    expect(stored().bookings).toHaveLength(1);
    expect(toast()!.action!.label).toMatch(/^Ghi chi/);
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings).toHaveLength(0);
  });

  it('a same-day hotel with no times lists "Nhận phòng" before "Trả phòng"', () => {
    const dayUse: Booking = { ...HOTEL, start: '2026-08-09', end: '2026-08-09' };
    const other: Booking = { ...HOTEL, id: 'h2', start: '2026-08-07', end: '2026-08-09' };
    const keys = bookingEventsOn([dayUse, other], '2026-08-09').map((e) => e.key);
    expect(keys).toHaveLength(3);
    expect(keys.indexOf('h1:in')).toBeLessThan(keys.indexOf('h1:out'));
    // timed rows of different bookings keep the usual rule (check-out before check-in)
    const timed = bookingEventsOn(
      [
        { ...HOTEL, start: '2026-08-09T11:00', end: '2026-08-10T11:00' },
        { ...HOTEL, id: 'h2', start: '2026-08-07T14:00', end: '2026-08-09T11:00' },
      ],
      '2026-08-09',
    ).map((e) => e.key);
    expect(timed).toEqual(['h2:out', 'h1:in']);
  });
});

describe('review PR #55, round 4', () => {
  it('budget-only save keeps every day, even one outside the date range', () => {
    const base = seed();
    const extra = { id: 'dx', date: '2026-08-15', activities: [] };
    const trip = seed({ days: [...base.days, extra] });
    function Live() {
      const t = useTrips((st) => st.trips[0]!);
      return <BudgetReport trip={t} />;
    }
    render(<Live />);
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ngân sách' }));
    fireEvent.change(screen.getByLabelText('Tổng ngân sách (đ)'), { target: { value: '8tr' } });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    });
    expect(stored().budget).toBe(8_000_000);
    expect(stored().days.map((d) => d.id)).toEqual(trip.days.map((d) => d.id));
  });

  it('a trip with no days stays without days after a budget edit', () => {
    seed({ days: [] });
    function Live() {
      const t = useTrips((st) => st.trips[0]!);
      return <BudgetReport trip={t} />;
    }
    render(<Live />);
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ngân sách' }));
    fireEvent.change(screen.getByLabelText('Tổng ngân sách (đ)'), { target: { value: '5tr' } });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    });
    expect(stored().days).toEqual([]);
  });

  it('leaving the trip page keeps a store-only action ("Ghi chi"), drops page-bound ones', () => {
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    const trip = seed({ bookings: [HOTEL] });
    const first = render(<TripPage id={trip.id} />);
    act(() => {
      showToast('Đã thêm đặt chỗ', undefined, bookingExpenseAction(update, 'h1', 1, 'x'));
    });
    first.unmount();
    expect(toast()!.action?.label).toMatch(/^Ghi chi/);
    const second = render(<TripPage id={trip.id} />);
    act(() => {
      showToast('Đã thêm', undefined, { label: 'Xem', onClick: () => {} });
    });
    second.unmount();
    expect(toast()!.action).toBeUndefined();
  });

  it('Bookings tab: an add without a price still confirms, with "Hoàn tác"', () => {
    seed();
    render(<LiveBookings />);
    fireEvent.click(screen.getAllByRole('button', { name: /Thêm đặt chỗ/ })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Tên/), { target: { value: 'VN245' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    });
    expect(toast()!.message).toBe('Đã thêm đặt chỗ “VN245”');
    expect(toast()!.action).toBeUndefined(); // no price → no "Ghi chi"
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings).toHaveLength(0);
  });

  it('phone: a day whose only mapped item is a booking still gets the map summary', () => {
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    const trip = seed({
      bookings: [{ ...HOTEL, place: { name: 'Mường Thanh', lat: 13.76, lng: 109.22 } }],
    });
    render(<TripPage id={trip.id} />);
    expect(screen.getByTestId('map-summary').textContent).toContain('1 đặt chỗ');
  });

  it('the first-sync skeleton gives up after 10 s and shows the empty state', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    useTrips.setState({ trips: [], hydrated: true });
    useSync.setState({ pulling: true });
    render(<TripsPage />);
    expect(screen.getByTestId('trips-sync-skeleton')).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(9_000);
    });
    expect(screen.getByTestId('trips-sync-skeleton')).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(1_500);
    });
    expect(screen.queryByTestId('trips-sync-skeleton')).toBeNull();
    expect(screen.getByText('Chưa có kế hoạch nào')).toBeDefined();
    useSync.setState({ pulling: false });
  });
});
