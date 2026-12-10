import { beforeEach, describe, expect, it } from 'vitest';
import { bookingExpenseAction } from './bookingExpense';
import { addBooking, createTrip } from '../../store/tripOps';
import { useToast } from '../../store/toast';
import type { Trip } from '../../types/trip';

beforeEach(() => {
  useToast.setState({ toast: null });
});

function setup(): { get: () => Trip; update: (fn: (t: Trip) => Trip) => void; id: string } {
  let trip = createTrip({ name: 'Phú Quốc', startDate: '2099-03-01', endDate: '2099-03-03' });
  trip = addBooking(trip, {
    type: 'rental',
    title: 'Thuê xe máy Phú Quốc',
    start: '2099-03-01T08:00',
    cost: 900000,
  });
  const id = trip.bookings[0]!.id;
  let current = trip;
  return {
    get: () => current,
    update: (fn) => {
      current = fn(current);
    },
    id,
  };
}

describe('#79 (a) · "Ghi chi" toast names the payment method and offers "Sửa"', () => {
  it('the success toast says the method and carries a "Sửa" action while the page editor is there', () => {
    const s = setup();
    const onEdit = (expenseId: string) => expect(expenseId).toBeTruthy();
    bookingExpenseAction(s.update, s.id, 900000, 'Thuê xe máy Phú Quốc', () => onEdit).onClick();
    const toast = useToast.getState().toast!;
    expect(toast.message).toBe('Đã ghi chi 900.000đ cho “Thuê xe máy Phú Quốc” · Tiền mặt');
    expect(toast.action?.label).toBe('Sửa');
    expect(toast.undo).toBeTypeOf('function');
  });

  it('without onEdit the toast keeps its old form: no "Sửa" button', () => {
    const s = setup();
    bookingExpenseAction(s.update, s.id, 900000, 'Thuê xe máy Phú Quốc').onClick();
    const toast = useToast.getState().toast!;
    expect(toast.action).toBeUndefined();
    expect(toast.undo).toBeTypeOf('function');
  });
});
