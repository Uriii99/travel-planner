// @vitest-environment jsdom
/**
 * Review PR #82 (#79 booking payment method): "Sửa" really opens the expense on every
 * "Ghi chi" path, a method the linked entry did not take is said out loud, and the method
 * picker only shows for a price the form keeps it for. All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../store/auth';
import { dismissToast, useToast } from '../../store/toast';
import { addBooking, createTrip, updateBooking } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, Trip } from '../../types/trip';
import { TripPage } from '../itinerary/TripPage';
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
