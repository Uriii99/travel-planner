// @vitest-environment jsdom
/**
 * Issue #108 "Khoản ghi trùng?": the expense form asks before logging a likely twin, and a
 * booking's "Ghi chi" next to a hand-logged twin offers to link it. All data invented.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../store/toast';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, Expense, Trip } from '../../types/trip';
import { BookingsView } from '../bookings/BookingsView';
import { bookingExpenseAction } from '../bookings/bookingExpense';
import { ExpenseTwinDialog } from './DuplicateExpenseDialog';
import { ExpenseForm } from './ExpenseForm';

const hotel: Booking = {
  id: 'b1',
  type: 'hotel',
  title: 'Khách sạn Mường Thanh',
  start: '2026-12-20T14:00',
  end: '2026-12-22T12:00',
  cost: 2_450_000,
};
const exp = (over: Partial<Expense> & { id: string; amount: number }): Expense => ({
  date: '2026-12-15',
  category: 'stay',
  paymentMethod: 'transfer',
  createdAt: '2026-12-15T00:00:00.000Z',
  ...over,
});

function seed(expenses: Expense[]): Trip {
  const trip = {
    ...createTrip({ name: 'Đà Nẵng', startDate: '2026-12-13', endDate: '2026-12-22' }),
    bookings: [hotel],
    expenses,
  };
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}
const stored = (): Trip => useTrips.getState().trips[0]!;
const toast = () => useToast.getState().toast;
const twinDialog = () => screen.queryByRole('dialog', { name: 'Khoản ghi trùng?' });

function LiveBookings() {
  const trip = useTrips((s) => s.trips[0]!);
  return <BookingsView trip={trip} />;
}

// Before the stay: the booking is upcoming, whatever day the suite runs.
const NOW = new Date('2026-12-14T09:00:00+07:00');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  stubMatchMedia(false);
  stubDialog();
  useToast.setState({ toast: null });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('expense form', () => {
  const logStay = (trip: Trip, onClose = vi.fn()) => {
    render(<ExpenseForm trip={trip} prefill={{ date: '2026-12-15' }} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Số tiền'), { target: { value: '2450000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu trú' }));
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Ghi lại' }));
    });
    return onClose;
  };

  it('asks before logging the money of a booking already logged; "Không ghi" keeps the form', () => {
    const trip = seed([exp({ id: 'e1', amount: 2_450_000, date: '2026-12-20', bookingId: 'b1' })]);
    const onClose = logStay(trip);
    const dialog = twinDialog()!;
    expect(dialog.textContent).toContain('2.450.000');
    expect(dialog.textContent).toContain('Đặt chỗ: Khách sạn Mường Thanh');
    expect(dialog.textContent).toContain('Bạn muốn tiếp tục ghi?');
    // The safe choice has focus: a second Enter never logs it twice.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Không ghi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Không ghi' }));
    expect(twinDialog()).toBeNull();
    expect(stored().expenses).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('"Tiếp tục ghi" logs it exactly as before (one entry, undo toast)', () => {
    const trip = seed([exp({ id: 'e1', amount: 2_450_000, date: '2026-12-20', bookingId: 'b1' })]);
    const onClose = logStay(trip);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục ghi' }));
    });
    expect(stored().expenses).toHaveLength(2);
    expect(toast()?.message).toMatch(/^Đã ghi 2\.450\.000/);
    expect(onClose).toHaveBeenCalled();
  });

  it('a planned cost explains that plans are not spending', () => {
    const base = seed([]);
    const trip: Trip = {
      ...base,
      days: base.days.map((d) =>
        d.date === '2026-12-15'
          ? {
              ...d,
              activities: [
                {
                  id: 'a1',
                  title: 'Cáp treo Bà Nà',
                  category: 'sight',
                  status: 'planned',
                  plannedCost: 250_000,
                },
              ],
            }
          : d,
      ),
    };
    useTrips.setState({ trips: [trip] });
    render(<ExpenseForm trip={trip} prefill={{ date: '2026-12-15' }} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Số tiền'), { target: { value: '250k' } });
    // A sight's cost is logged as a ticket — the planned check needs the same category.
    fireEvent.click(screen.getByRole('button', { name: 'Vé tham quan' }));
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Ghi lại' }));
    });
    const text = twinDialog()!.textContent!;
    expect(text).toContain('Dự kiến: Cáp treo Bà Nà');
    expect(text).toContain('Dự kiến không tính vào tổng chi');
  });

  it('two hand-logged entries never ask, and an edit never asks', () => {
    const trip = seed([exp({ id: 'e1', amount: 2_450_000 })]);
    logStay(trip);
    expect(twinDialog()).toBeNull();
    expect(stored().expenses).toHaveLength(2);
    cleanup();
    const edit = stored().expenses[1]!;
    render(<ExpenseForm trip={stored()} prefill={{ edit }} onClose={vi.fn()} />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(twinDialog()).toBeNull();
  });
});

describe('booking "Ghi chi" next to a hand-logged twin (R4)', () => {
  const hand = () => exp({ id: 'e1', amount: 2_450_000, note: 'cọc ks' });
  const tapGhiChi = () => {
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Ghi chi' }));
  };

  it('"gắn khoản đó" links the entry instead of adding one — undo unlinks', () => {
    seed([hand()]);
    tapGhiChi();
    expect(twinDialog()!.textContent).toContain('Ghi chú: “cọc ks”');
    expect(twinDialog()!.textContent).toContain('chưa gắn đặt chỗ nào');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Không – gắn khoản đó vào đặt chỗ' }));
    });
    expect(stored().expenses).toHaveLength(1);
    // Linked, and still counted as the user left it (not fixed).
    expect(stored().expenses[0]).toMatchObject({ id: 'e1', bookingId: 'b1', fixed: false });
    expect(screen.getByText('Đã ghi chi')).toBeTruthy();
    act(() => {
      toast()!.undo!();
    });
    expect(stored().expenses[0]!.bookingId).toBeUndefined();
    expect(stored().expenses[0]!.fixed).toBeUndefined();
  });

  it('checked again on click (review PR #115): logged elsewhere meanwhile → no second link', () => {
    seed([hand()]);
    tapGhiChi();
    // Another tab logged the booking while the dialog was open.
    act(() => {
      useTrips.setState({
        trips: [
          {
            ...stored(),
            expenses: [
              ...stored().expenses,
              exp({ id: 'e2', amount: 2_450_000, date: '2026-12-20', bookingId: 'b1' }),
            ],
          },
        ],
      });
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Không – gắn khoản đó vào đặt chỗ' }));
    });
    expect(stored().expenses.filter((e) => e.bookingId === 'b1')).toHaveLength(1);
    expect(stored().expenses.find((e) => e.id === 'e1')!.bookingId).toBeUndefined();
    expect(toast()?.message).toBe('Khoản chi của đặt chỗ này đã được ghi rồi');
  });

  it('checked again on click: the hand-logged entry was deleted meanwhile → says so', () => {
    seed([hand()]);
    tapGhiChi();
    act(() => {
      useTrips.setState({ trips: [{ ...stored(), expenses: [] }] });
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Không – gắn khoản đó vào đặt chỗ' }));
    });
    expect(stored().expenses).toHaveLength(0);
    expect(toast()?.message).toMatch(/^Không gắn được — khoản đó vừa bị sửa, xóa/);
  });

  it("checked again on click: the entry's amount was edited meanwhile → not linked", () => {
    seed([hand()]);
    tapGhiChi();
    act(() => {
      useTrips.setState({
        trips: [{ ...stored(), expenses: [{ ...stored().expenses[0]!, amount: 2_000_000 }] }],
      });
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Không – gắn khoản đó vào đặt chỗ' }));
    });
    expect(stored().expenses[0]!.bookingId).toBeUndefined();
    expect(toast()?.message).toMatch(/^Không gắn được — khoản đó vừa bị sửa, xóa/);
  });

  it('"Tiếp tục ghi khoản mới" logs the booking as before', () => {
    seed([hand()]);
    tapGhiChi();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục ghi khoản mới' }));
    });
    expect(stored().expenses).toHaveLength(2);
    expect(stored().expenses[1]).toMatchObject({ bookingId: 'b1', amount: 2_450_000 });
  });

  it('the toast action cannot ask: it logs nothing and says why', () => {
    seed([hand()]);
    const update = (fn: (t: Trip) => Trip) => useTrips.setState({ trips: [fn(stored())] });
    act(() => {
      bookingExpenseAction(update, 'b1', 2_450_000, hotel.title).onClick();
    });
    expect(stored().expenses).toHaveLength(1);
    expect(toast()?.message).toMatch(/^Khoản ghi trùng\? Đã có 2\.450\.000.*15\/12/);
  });

  it('the add toast\'s twin keeps the booking-add undo and offers "Xem" (review PR #115)', () => {
    seed([hand()]);
    const update = (fn: (t: Trip) => Trip) => useTrips.setState({ trips: [fn(stored())] });
    const undo = vi.fn();
    const view = vi.fn();
    act(() => {
      bookingExpenseAction(update, 'b1', 2_450_000, hotel.title, undefined, false, {
        undo,
        view: () => view,
      }).onClick();
    });
    // Leads with the add, so its "Hoàn tác" reads as undoing the add.
    expect(toast()?.message).toMatch(
      /^Đã thêm đặt chỗ “.*”, chưa ghi chi — .*Bấm “Xem” để chọn\.$/,
    );
    expect(toast()?.undo).toBe(undo);
    act(() => {
      toast()!.action!.onClick();
    });
    expect(view).toHaveBeenCalledWith(expect.objectContaining({ id: 'e1' }));
  });

  it('"Xem" asks again on tap: the view that would show the choice is gone → says where', () => {
    seed([hand()]);
    const update = (fn: (t: Trip) => Trip) => useTrips.setState({ trips: [fn(stored())] });
    let mounted = true;
    const open = vi.fn();
    act(() => {
      bookingExpenseAction(update, 'b1', 2_450_000, hotel.title, undefined, false, {
        undo: vi.fn(),
        view: () => (mounted ? open : undefined),
      }).onClick();
    });
    mounted = false; // e.g. switched to another tab of the trip
    act(() => {
      toast()!.action!.onClick();
    });
    expect(open).not.toHaveBeenCalled();
    expect(toast()?.message).toBe('Mở thẻ đặt chỗ để chọn khoản ghi trùng.');
  });

  it('no twin: "Ghi chi" logs at once, as before', () => {
    seed([]);
    tapGhiChi();
    expect(twinDialog()).toBeNull();
    expect(stored().expenses).toHaveLength(1);
  });
});

describe('R1 chip (review PR #115)', () => {
  it('an imported entry of the activity is shown as "Nhập từ file", not "Ghi từ lịch trình"', () => {
    const base = seed([]);
    const trip: Trip = {
      ...base,
      days: base.days.map((d, i) =>
        i === 0
          ? {
              ...d,
              activities: [{ id: 'a1', title: 'Cáp treo', category: 'sight', status: 'planned' }],
            }
          : d,
      ),
    };
    const e = exp({ id: 'e1', amount: 250_000, activityId: 'a1', source: 'import' });
    render(
      <ExpenseTwinDialog
        trip={trip}
        hit={{ kind: 'expense', expense: e, rule: 'activity', source: 'Nhập từ file: Cáp treo' }}
        onContinue={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(twinDialog()!.textContent).toContain('Nhập từ file: Cáp treo');
    expect(twinDialog()!.textContent).not.toContain('Ghi từ lịch trình');
  });
});
