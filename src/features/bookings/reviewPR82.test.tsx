// @vitest-environment jsdom
/**
 * Review PR #82 (#79 booking payment method): "Sửa" really opens the expense on every
 * "Ghi chi" path, a method the linked entry did not take is said out loud, and the method
 * picker only shows for a price the form keeps it for. All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../store/auth';
import { Toaster } from '../../components/Toaster';
import { dismissToast, useToast } from '../../store/toast';
import { addBooking, createTrip, updateBooking } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, Trip } from '../../types/trip';
import { TripPage } from '../itinerary/TripPage';
import { ExpenseForm } from '../expenses/ExpenseForm';
import { BookingForm } from './BookingForm';
import { announceLinkedChange, linkedChange, logBookingExpenseOnce } from './bookingExpense';

vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

const NOW = new Date('2026-08-01T09:00:00+07:00'); // before a 08–10/08 trip
const RENTAL: Omit<Booking, 'id'> = {
  type: 'rental',
  title: 'Thuê xe máy Phú Quốc',
  start: '2026-08-08T09:00',
  end: '2026-08-10T18:00',
  cost: 900_000,
};

const base = () => createTrip({ name: 'Phú Quốc', startDate: '2026-08-08', endDate: '2026-08-10' });
const toast = () => useToast.getState().toast;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  stubMatchMedia(false);
  stubDialog();
  localStorage.clear(); // remembered method → Tiền mặt
});
afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
});

describe('finding 1–2 · "Sửa" on the "Ghi chi" toast opens the expense just logged', () => {
  it('card "Ghi chi" → toast has "Sửa" → it opens "Sửa khoản chi" for that entry', () => {
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    const trip = addBooking(base(), RENTAL);
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripPage id={trip.id} />);
    const nav = screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
    act(() => {
      fireEvent.click(within(nav).getByRole('button', { name: 'Đặt chỗ' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Ghi chi' }));
    });
    // The toast was built by a render whose trip had no expense yet.
    expect(toast()!.message).toMatch(/· Tiền mặt$/);
    expect(toast()!.action?.label).toBe('Sửa');
    act(() => {
      toast()!.action!.onClick();
    });
    expect(screen.getByText('Sửa khoản chi')).toBeTruthy();
  });
});

describe('finding 3 + 6 · a method the linked entry did not take is announced', () => {
  const logged = (payment?: Booking['payment']) => {
    const t = addBooking(base(), { ...RENTAL, payment });
    return logBookingExpenseOnce(t, t.bookings[0]!);
  };
  const edit = (prev: Trip, patch: Partial<Booking>) => {
    const id = prev.bookings[0]!.id;
    const next = updateBooking(prev, id, patch);
    announceLinkedChange(() => {}, linkedChange(prev, next, id));
    return next;
  };

  it('booking had no method: setting Thẻ keeps the entry and says "vẫn ghi Tiền mặt"', () => {
    const next = edit(logged(), { payment: 'card' });
    expect(next.expenses[0]!.paymentMethod).toBe('cash');
    expect(toast()!.message).toBe('Khoản chi 900.000đ vẫn ghi Tiền mặt');
  });

  it('entry set by hand: changing the booking method says which one it still has', () => {
    const prev = logged('card');
    const byHand = {
      ...prev,
      expenses: prev.expenses.map((e) => ({ ...e, paymentMethod: 'transfer' as const })),
    };
    edit(byHand, { payment: 'cash' });
    expect(toast()!.message).toBe('Khoản chi 900.000đ vẫn ghi Chuyển khoản');
  });

  it('with a price change too, the update toast carries it', () => {
    edit(logged(), { payment: 'card', cost: 1_000_000 });
    expect(toast()!.message).toMatch(/^Đã cập nhật khoản chi .* · vẫn ghi Tiền mặt$/);
  });

  it('unchanged: an entry that follows still reads "· Thẻ"; no method change, no toast', () => {
    edit(logged('cash'), { payment: 'card' });
    expect(toast()!.message).toMatch(/^Đã cập nhật khoản chi 900\.000đ.* · Thẻ$/);
    dismissToast();
    edit(logged(), { note: 'mũ bảo hiểm' });
    expect(toast()).toBeNull();
  });
});

describe('finding 5 · the method picker shows only for a price above 0', () => {
  it('"0" or an unreadable price hides "Thanh toán bằng"; 900k shows it', () => {
    render(<BookingForm trip={base()} onSave={() => {}} onClose={() => {}} />);
    const price = screen.getByLabelText(/^Giá/);
    const group = () => screen.queryByRole('group', { name: /Thanh toán bằng/ });
    fireEvent.change(price, { target: { value: '0' } });
    expect(group()).toBeNull();
    fireEvent.change(price, { target: { value: 'abc' } });
    expect(group()).toBeNull();
    fireEvent.change(price, { target: { value: '900k' } });
    expect(group()).toBeTruthy();
  });
});

describe('review round 2', () => {
  const openBookings = () => {
    const nav = screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
    act(() => {
      fireEvent.click(within(nav).getByRole('button', { name: 'Đặt chỗ' }));
    });
  };

  it('"Ghi chi" tapped after leaving the trip page: no "Sửa" bound to the gone page', () => {
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    const trip = base();
    useTrips.setState({ trips: [trip], hydrated: true });
    const page = render(<TripPage id={trip.id} />);
    openBookings();
    fireEvent.click(screen.getAllByRole('button', { name: /Thêm đặt chỗ/ })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Thêm đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Tên/), { target: { value: 'Xe đón' } });
    fireEvent.change(within(dialog).getByLabelText(/Giá/), { target: { value: '300k' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    });
    const logAction = toast()!.action!;
    expect(logAction.label).toMatch(/^Ghi chi/);
    page.unmount();
    act(() => {
      logAction.onClick();
    });
    expect(toast()!.message).toMatch(/^Đã ghi chi 300\.000đ/);
    expect(toast()!.action).toBeUndefined(); // no dead "Sửa"
    expect(toast()!.undo).toBeDefined();
  });

  it('"Sửa" on an expense deleted meanwhile says so instead of opening nothing', () => {
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    const trip = addBooking(base(), RENTAL);
    useTrips.setState({ trips: [trip], hydrated: true });
    render(<TripPage id={trip.id} />);
    openBookings();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Ghi chi' }));
    });
    const edit = toast()!.action!;
    act(() => {
      useTrips.setState({ trips: [{ ...useTrips.getState().trips[0]!, expenses: [] }] });
    });
    act(() => {
      edit.onClick();
    });
    expect(toast()!.message).toBe('Không mở được — khoản chi này đã bị xóa');
    expect(screen.queryByText('Sửa khoản chi')).toBeNull();
    // Focus is anchored on the current tab even then, never left on <body> (round 4).
    const nav = screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
    expect(document.activeElement).toBe(within(nav).getByRole('button', { name: 'Đặt chỗ' }));
  });

  it('a keyboard "Sửa" hands focus to "Hoàn tác" before the dialog records its opener', () => {
    act(() => {
      useToast.setState({
        toast: {
          id: 99,
          message: 'Đã ghi chi',
          undo: () => {},
          action: { label: 'Sửa', onClick: () => {} },
        },
      });
    });
    render(<Toaster />);
    const sua = screen.getByRole('button', { name: 'Sửa' });
    sua.focus();
    act(() => {
      fireEvent.click(sua);
    });
    expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hoàn tác' }));
  });

  it('hand-edited fields AND a method not taken: the toast says both', () => {
    const t = addBooking(base(), RENTAL);
    const prev = logBookingExpenseOnce(t, t.bookings[0]!);
    const byHand = {
      ...prev,
      expenses: prev.expenses.map((e) => ({ ...e, amount: 500_000 })),
    };
    const id = byHand.bookings[0]!.id;
    const next = updateBooking(byHand, id, { cost: 1_000_000, payment: 'card' });
    announceLinkedChange(() => {}, linkedChange(byHand, next, id));
    expect(toast()!.message).toBe(
      'Khoản chi 500.000đ giữ nguyên phần bạn đã tự sửa · vẫn ghi Tiền mặt',
    );
  });

  it('the split hint stays right under the price; the method picker comes after it', () => {
    const trip = base();
    render(<BookingForm trip={trip} onSave={() => {}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thuê xe' }));
    for (const [label, value] of [
      ['Nhận xe — ngày', '08/08/2026'],
      ['Trả xe — ngày', '10/08/2026'],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      fireEvent.blur(screen.getByLabelText(label));
    }
    fireEvent.change(screen.getByLabelText(/Giá thuê/), { target: { value: '390k' } });
    const hint = screen.getByTestId('spread-hint');
    const group = screen.getByRole('group', { name: /Thanh toán bằng/ });
    expect(hint.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('review round 3', () => {
  it('"Sửa" closes the toast (no "Hoàn tác" left to delete the edited entry) and the form hands focus back to the current tab', () => {
    useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
    const trip = addBooking(base(), RENTAL);
    useTrips.setState({ trips: [trip], hydrated: true });
    render(
      <>
        <TripPage id={trip.id} />
        <Toaster />
      </>,
    );
    const nav = screen.getByRole('navigation', { name: 'Chế độ xem kế hoạch' });
    const tab = within(nav).getByRole('button', { name: 'Đặt chỗ' });
    act(() => {
      fireEvent.click(tab);
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Ghi chi' }));
    });
    const sua = screen.getByRole('button', { name: 'Sửa' });
    sua.focus();
    act(() => {
      fireEvent.click(sua);
    });
    expect(toast()).toBeNull();
    const dialog = screen.getByRole('dialog', { name: 'Sửa khoản chi' });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    });
    expect(screen.queryByRole('dialog', { name: 'Sửa khoản chi' })).toBeNull();
    expect(document.activeElement).toBe(tab);
  });

  it('an unknown method from a newer build reads "Khác" in the toast, never "undefined"', () => {
    const t = addBooking(base(), RENTAL);
    const prev = logBookingExpenseOnce(t, t.bookings[0]!);
    const newer = {
      ...prev,
      expenses: prev.expenses.map((e) => ({ ...e, paymentMethod: 'ewallet' as never })),
    };
    const id = newer.bookings[0]!.id;
    const next = updateBooking(newer, id, { payment: 'card' });
    announceLinkedChange(() => {}, linkedChange(newer, next, id));
    expect(toast()!.message).toBe('Khoản chi 900.000đ vẫn ghi Khác');
  });
});

describe('review round 4 (PR #82 nits, fixed in PR #90)', () => {
  const logged = () => {
    const t = addBooking(base(), RENTAL);
    return logBookingExpenseOnce(t, t.bookings[0]!);
  };

  it('"vẫn ghi Tiền mặt" offers "Đổi sang Thẻ": one tap applies it, "Hoàn tác" puts it back', () => {
    const prev = logged();
    useTrips.setState({ trips: [prev], hydrated: true });
    const id = prev.bookings[0]!.id;
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    const next = updateBooking(prev, id, { payment: 'card' });
    useTrips.setState({ trips: [next] });
    announceLinkedChange(live, linkedChange(prev, next, id));
    expect(toast()!.action?.label).toBe('Đổi sang Thẻ');
    expect(toast()!.action?.keep).toBe(true);
    toast()!.action!.onClick();
    expect(useTrips.getState().trips[0]!.expenses[0]!.paymentMethod).toBe('card');
    expect(toast()!.message).toBe('Đã đổi khoản chi sang Thẻ');
    toast()!.undo!();
    expect(useTrips.getState().trips[0]!.expenses[0]!.paymentMethod).toBe('cash');
  });

  it('"Hoàn tác" after "Đổi sang Thẻ" leaves an entry no longer linked to the booking alone (review phase-9)', () => {
    const prev = logged();
    useTrips.setState({ trips: [prev], hydrated: true });
    const id = prev.bookings[0]!.id;
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    const next = updateBooking(prev, id, { payment: 'card' });
    useTrips.setState({ trips: [next] });
    announceLinkedChange(live, linkedChange(prev, next, id));
    toast()!.action!.onClick();
    const undo = toast()!.undo!;
    // Meanwhile the entry was unlinked from the booking.
    live((t) => ({ ...t, expenses: t.expenses.map((e) => ({ ...e, bookingId: undefined })) }));
    undo();
    expect(useTrips.getState().trips[0]!.expenses[0]!.paymentMethod).toBe('card');
  });

  it('"Đổi sang Thẻ" after the entry changed meanwhile overwrites nothing and says so', () => {
    const prev = logged();
    const id = prev.bookings[0]!.id;
    const next = updateBooking(prev, id, { payment: 'card' });
    const changed = {
      ...next,
      expenses: next.expenses.map((e) => ({ ...e, paymentMethod: 'transfer' as const })),
    };
    useTrips.setState({ trips: [changed], hydrated: true });
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    announceLinkedChange(live, linkedChange(prev, next, id));
    toast()!.action!.onClick();
    expect(useTrips.getState().trips[0]!.expenses[0]!.paymentMethod).toBe('transfer');
    expect(toast()!.message).toBe('Không đổi được — khoản chi đã thay đổi');
  });

  it('saving an edit unchanged does not overwrite the remembered method; changing it does', () => {
    localStorage.setItem('travel-planner:last-payment-method', 'cash');
    const prev = addBooking(base(), { ...RENTAL, payment: 'card' });
    const trip = logBookingExpenseOnce(prev, prev.bookings[0]!);
    useTrips.setState({ trips: [trip], hydrated: true });
    const edit = trip.expenses[0]!;
    const first = render(<ExpenseForm trip={trip} prefill={{ edit }} onClose={() => {}} />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(localStorage.getItem('travel-planner:last-payment-method')).toBe('cash');
    first.unmount();
    render(<ExpenseForm trip={trip} prefill={{ edit }} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển khoản' }));
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(localStorage.getItem('travel-planner:last-payment-method')).toBe('transfer');
  });

  it('"Hoàn tác" after "Đổi sang Thẻ" when the entry changed meanwhile undoes nothing, the booking edit included (PR #96)', () => {
    const prev = logged();
    const id = prev.bookings[0]!.id;
    const next = updateBooking(prev, id, { payment: 'card', cost: 1_000_000 });
    useTrips.setState({ trips: [next], hydrated: true });
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    announceLinkedChange(live, linkedChange(prev, next, id));
    toast()!.action!.onClick(); // Đổi sang Thẻ
    const undo = toast()!.undo!;
    // Meanwhile the entry's method is set by hand.
    live((t) => ({ ...t, expenses: t.expenses.map((e) => ({ ...e, paymentMethod: 'transfer' })) }));
    undo();
    const after = useTrips.getState().trips[0]!;
    expect(after.expenses[0]!.paymentMethod).toBe('transfer');
    expect(after.bookings[0]!.cost).toBe(1_000_000); // the booking edit stays
    expect(toast()!.message).toBe('Không hoàn tác được — khoản chi đã thay đổi');
  });

  it('"Hoàn tác" after "Đổi sang Thẻ" when the booking was saved again changes nothing at all (PR #96)', () => {
    const prev = logged();
    const id = prev.bookings[0]!.id;
    const next = updateBooking(prev, id, { payment: 'card', cost: 1_000_000 });
    useTrips.setState({ trips: [next], hydrated: true });
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    announceLinkedChange(live, linkedChange(prev, next, id));
    toast()!.action!.onClick(); // Đổi sang Thẻ
    const undo = toast()!.undo!;
    // The booking is saved again with a change that moves no entry field.
    live((t) => updateBooking(t, id, { note: 'ghi chú mới' }));
    undo();
    const after = useTrips.getState().trips[0]!;
    expect(after.expenses[0]!.paymentMethod).toBe('card'); // not half undone
    expect(after.bookings[0]!.cost).toBe(1_000_000);
    expect(toast()!.message).toBe('Không hoàn tác được — đặt chỗ đã được sửa tiếp');
  });

  it('"Hoàn tác" after "Đổi sang Thẻ" puts back the method set by hand, not the booking old method (PR #96)', () => {
    // Booking paid cash; its entry set to transfer by hand.
    const t0 = addBooking(base(), { ...RENTAL, payment: 'cash' });
    const logged0 = logBookingExpenseOnce(t0, t0.bookings[0]!);
    const prev = {
      ...logged0,
      expenses: logged0.expenses.map((e) => ({ ...e, paymentMethod: 'transfer' as const })),
    };
    const id = prev.bookings[0]!.id;
    const next = updateBooking(prev, id, { payment: 'card', cost: 1_000_000 });
    useTrips.setState({ trips: [next], hydrated: true });
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    announceLinkedChange(live, linkedChange(prev, next, id));
    expect(toast()!.action?.label).toBe('Đổi sang Thẻ');
    toast()!.action!.onClick();
    expect(useTrips.getState().trips[0]!.expenses[0]!.paymentMethod).toBe('card');
    toast()!.undo!();
    const back = useTrips.getState().trips[0]!;
    expect(back.expenses[0]!.paymentMethod).toBe('transfer'); // before: cash
    expect(back.bookings[0]!.payment).toBe('cash');
    expect(back.bookings[0]!.cost).toBe(900_000);
  });

  it('"Đổi sang Thẻ" on an update toast keeps its booking undo: "Hoàn tác" puts both back (review phase-9)', () => {
    const prev = logged();
    const id = prev.bookings[0]!.id;
    const next = updateBooking(prev, id, { payment: 'card', cost: 1_000_000 });
    useTrips.setState({ trips: [next], hydrated: true });
    const live = (fn: (t: Trip) => Trip) => {
      act(() => {
        useTrips.setState({ trips: [fn(useTrips.getState().trips[0]!)] });
      });
    };
    announceLinkedChange(live, linkedChange(prev, next, id));
    expect(toast()!.message).toMatch(/^Đã cập nhật khoản chi/);
    toast()!.action!.onClick(); // Đổi sang Thẻ
    expect(useTrips.getState().trips[0]!.expenses[0]!.paymentMethod).toBe('card');
    // Its "Hoàn tác" undoes the booking edit too, and the toast says so (PR #96 review).
    expect(toast()!.message).toBe(
      'Đã đổi khoản chi sang Thẻ · Hoàn tác trả lại cả lần sửa đặt chỗ',
    );
    toast()!.undo!();
    const back = useTrips.getState().trips[0]!;
    expect(back.expenses[0]!.paymentMethod).toBe('cash');
    expect(back.bookings[0]!.cost).toBe(900_000);
    expect(back.bookings[0]!.payment).toBeUndefined();
  });
});
