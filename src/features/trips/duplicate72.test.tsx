// @vitest-environment jsdom
/**
 * #72: "Nhân bản" always opens a dialog (dates; the keep choice only when the trip has
 * money logged from its bookings; shift + warning step); the copy never carries booking
 * codes. A priced booking shows "Ghi chi" or "Đã ghi chi".
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingsView } from '../bookings/BookingsView';
import { useAuth } from '../../store/auth';
import { addActivity, addBooking, addExpense, createTrip } from '../../store/tripOps';
import { DuplicateTripDialog } from './DuplicateTripDialog';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Trip } from '../../types/trip';
import { TripsPage } from './TripsPage';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useAuth.setState({ user: { id: 'u1', username: 'an' } } as never);
});
afterEach(cleanup);

function withHotel(linked: boolean): Trip {
  let t = createTrip({ name: 'Hà Nội', startDate: '2099-03-01', endDate: '2099-03-03' });
  t = addBooking(t, {
    type: 'hotel',
    title: 'Meek House',
    start: '2099-03-01T14:00',
    end: '2099-03-03T12:00',
    cost: 1800000,
    code: 'MH-7781',
  });
  if (linked)
    t = addExpense(t, {
      date: '2099-03-01',
      amount: 1800000,
      category: 'stay',
      paymentMethod: 'card',
      bookingId: t.bookings[0]!.id,
      spreadDays: 2,
    });
  return t;
}

describe('#72 · "Nhân bản" dialog: dates, keep mode only with booking money, shift and warnings', () => {
  it('no booking-linked expense: the dialog still asks for the start date, then duplicates', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    expect(within(dlg).queryByRole('radio')).toBeNull();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(useTrips.getState().trips).toHaveLength(2);
  });

  it('a new start date moves the plan days only; bookings keep their dates after a warning step', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    fireEvent.click(within(dlg).getByRole('radio', { name: /Giữ các khoản đã ghi chi/ }));
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '10/04/2099' } });
    fireEvent.blur(field);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).toContain(
      'Đặt chỗ và khoản chi giữ ngày cũ',
    );
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const copy = useTrips.getState().trips[1]!;
    expect(copy.startDate).toBe('2099-04-10');
    expect(copy.endDate).toBe('2099-04-12');
    expect(copy.days[0]!.date).toBe('2099-04-10');
    expect(copy.bookings[0]!.start).toBe('2099-03-01T14:00');
    expect(copy.expenses[0]!.date).toBe('2099-03-01');
  });

  it('the end date can be set; a shorter range keeps only the days it covers', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const end = within(dlg).getByLabelText('Ngày kết thúc');
    fireEvent.change(end, { target: { value: '02/03/2099' } });
    fireEvent.blur(end);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const copy = useTrips.getState().trips[1]!;
    expect(copy.endDate).toBe('2099-03-02');
    expect(copy.days).toHaveLength(2);
  });

  it('shortening over a day with activities warns that they are not copied', () => {
    const base = withHotel(false);
    const t = addActivity(base, base.days[2]!.id, {
      title: 'Chợ đêm',
      category: 'food',
    });
    useTrips.setState({ trips: [t], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const end = within(dlg).getByLabelText('Ngày kết thúc');
    fireEvent.change(end, { target: { value: '02/03/2099' } });
    fireEvent.blur(end);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).toContain('1 ngày cuối có hoạt động');
  });

  it('without the shift, an activity named like a booking is named in the warning', () => {
    const base = withHotel(false);
    const t = addActivity(base, base.days[0]!.id, { title: 'Meek House', category: 'stay' });
    useTrips.setState({ trips: [t], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '10/04/2099' } });
    fireEvent.blur(field);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const text = within(dlg).getByRole('alert').textContent!;
    expect(text).toContain('Hoạt động trùng tên đặt chỗ');
    expect(text).toContain('Meek House');
  });

  it('ticking "dời cả đặt chỗ" moves bookings, kept expenses and plan days by the same offset', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    fireEvent.click(within(dlg).getByRole('radio', { name: /Giữ các khoản đã ghi chi/ }));
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '10/04/2099' } });
    fireEvent.blur(field);
    expect(within(dlg).getByRole('checkbox')).toHaveProperty('checked', false);
    fireEvent.click(within(dlg).getByRole('checkbox'));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).toContain('đã dời tới 40 ngày');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const copy = useTrips.getState().trips[1]!;
    expect(copy.days[0]!.date).toBe('2099-04-10');
    expect(copy.bookings[0]!.start).toBe('2099-04-10T14:00');
    expect(copy.bookings[0]!.end).toBe('2099-04-12T12:00');
    expect(copy.expenses[0]!.date).toBe('2099-04-10');
  });

  it('without copying expenses, the shift wording names only bookings', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '10/04/2099' } });
    fireEvent.blur(field);
    expect(within(dlg).getByText(/^Dời cả đặt chỗ/)).toBeDefined();
    fireEvent.click(within(dlg).getByRole('checkbox'));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const text = within(dlg).getByRole('alert').textContent!;
    expect(text).toContain('Đặt chỗ đã dời tới 40 ngày');
    expect(text).not.toContain('khoản chi');
  });

  it('a copy longer than the trip limit cannot be duplicated', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const end = within(dlg).getByLabelText('Ngày kết thúc');
    fireEvent.change(end, { target: { value: '30/06/2099' } });
    fireEvent.blur(end);
    expect(within(dlg).getByRole('alert').textContent).toContain('Kế hoạch tối đa 60 ngày');
    expect(within(dlg).getByRole('button', { name: 'Nhân bản' })).toHaveProperty('disabled', true);
    expect(useTrips.getState().trips).toHaveLength(1);
  });

  it('a booking already outside the trip is not a new warning when only the end date moves', () => {
    let t = createTrip({ name: 'Hà Nội', startDate: '2099-03-01', endDate: '2099-03-03' });
    t = addBooking(t, { type: 'bus', title: 'Xe', start: '2099-02-27T10:00' });
    useTrips.setState({ trips: [t], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const end = within(dlg).getByLabelText('Ngày kết thúc');
    fireEvent.change(end, { target: { value: '02/03/2099' } });
    fireEvent.blur(end);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(useTrips.getState().trips).toHaveLength(2);
  });

  it('a sync that moves the trip clears a warning step the user had reached', () => {
    const t = withHotel(false);
    const { rerender } = render(
      <DuplicateTripDialog trip={t} onClose={() => {}} onConfirm={() => {}} />,
    );
    fireEvent.change(screen.getByLabelText('Ngày bắt đầu'), { target: { value: '10/04/2099' } });
    fireEvent.blur(screen.getByLabelText('Ngày bắt đầu'));
    fireEvent.click(screen.getByRole('button', { name: 'Nhân bản' }));
    expect(screen.getByRole('alert')).toBeDefined();
    const moved = { ...t, startDate: '2099-03-05', endDate: '2099-03-07' };
    rerender(<DuplicateTripDialog trip={moved} onClose={() => {}} onConfirm={() => {}} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByLabelText('Ngày bắt đầu') as HTMLInputElement).value).toBe('10/04/2099');
  });

  it("a same-name warning counts only a booking shown on the activity's own day", () => {
    const base = withHotel(false);
    const t = addActivity(base, base.days[1]!.id, { title: 'Meek House', category: 'stay' });
    useTrips.setState({ trips: [t], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '10/04/2099' } });
    fireEvent.blur(field);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).not.toContain('Hoạt động trùng tên');
  });

  it('a trip date changed by a sync while the dialog is open moves the copy with it', () => {
    const t = withHotel(false);
    const { rerender } = render(
      <DuplicateTripDialog trip={t} onClose={() => {}} onConfirm={() => {}} />,
    );
    const moved = { ...t, startDate: '2099-03-05', endDate: '2099-03-07' };
    rerender(<DuplicateTripDialog trip={moved} onClose={() => {}} onConfirm={() => {}} />);
    expect((screen.getByLabelText('Ngày bắt đầu') as HTMLInputElement).value).toBe('05/03/2099');
    expect((screen.getByLabelText('Ngày kết thúc') as HTMLInputElement).value).toBe('07/03/2099');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('an untouched copy with a booking already outside the trip duplicates at once', () => {
    let t = createTrip({ name: 'Hà Nội', startDate: '2099-03-01', endDate: '2099-03-03' });
    t = addBooking(t, { type: 'bus', title: 'Xe', start: '2099-02-27T10:00' });
    useTrips.setState({ trips: [t], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(useTrips.getState().trips).toHaveLength(2);
  });

  it('the shift option appears only when the start date moves', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const end = within(dlg).getByLabelText('Ngày kết thúc');
    fireEvent.change(end, { target: { value: '02/03/2099' } });
    fireEvent.blur(end);
    expect(within(dlg).queryByRole('checkbox')).toBeNull();
  });

  it('a shifted booking that ends past the new range is counted as outside the plan', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '10/04/2099' } });
    fireEvent.blur(field);
    fireEvent.click(within(dlg).getByRole('checkbox'));
    const end = within(dlg).getByLabelText('Ngày kết thúc');
    fireEvent.change(end, { target: { value: '11/04/2099' } });
    fireEvent.blur(end);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).toContain('1 đặt chỗ');
  });

  it('a kept expense left outside the new range is counted in the warning', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    fireEvent.click(within(dlg).getByRole('radio', { name: /Giữ các khoản đã ghi chi/ }));
    const field = within(dlg).getByLabelText('Ngày bắt đầu');
    fireEvent.change(field, { target: { value: '05/03/2099' } });
    fireEvent.blur(field);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).toContain('1 khoản ghi chi');
  });

  it('with a booking-linked expense: default keeps no money; the other choice keeps it', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    expect(within(dlg).getByRole('radio', { name: /Chỉ lấy làm mẫu/ })).toHaveProperty(
      'checked',
      true,
    );
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const [, copy] = useTrips.getState().trips;
    expect(copy!.expenses).toHaveLength(0);
    expect(copy!.bookings[0]!.code).toBeUndefined();
    expect(useTrips.getState().trips[0]!.expenses).toHaveLength(1);
  });

  it('choosing "Giữ các khoản đã ghi chi" copies only the booking-linked expense', () => {
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    const dlg = screen.getByRole('dialog');
    fireEvent.click(within(dlg).getByRole('radio', { name: /Giữ các khoản đã ghi chi/ }));
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    const [, copy] = useTrips.getState().trips;
    expect(copy!.expenses).toHaveLength(1);
    expect(copy!.expenses[0]!.bookingId).toBe(copy!.bookings[0]!.id);
  });
});

describe('#72 · a priced booking shows its expense state', () => {
  it('no expense yet: "Chưa ghi chi" and "Ghi chi" logs it, linked to the booking', () => {
    const t = withHotel(false);
    useTrips.setState({ trips: [t], hydrated: true });
    render(<BookingsView trip={useTrips.getState().trips[0]!} />);
    expect(screen.getByText('Chưa ghi chi')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Ghi chi' }));
    const after = useTrips.getState().trips[0]!;
    expect(after.expenses).toHaveLength(1);
    expect(after.expenses[0]!.bookingId).toBe(after.bookings[0]!.id);
  });

  it('with an expense: "Đã ghi chi" opens that expense', () => {
    const onOpenExpense = vi.fn();
    const t = withHotel(true);
    render(<BookingsView trip={t} onOpenExpense={onOpenExpense} />);
    expect(screen.queryByRole('button', { name: 'Ghi chi' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Đã ghi chi/ }));
    expect(onOpenExpense).toHaveBeenCalledWith(t.expenses[0]!.id);
  });
});

describe('review PR #75 · duplicate dialog', () => {
  const open = () => {
    render(<TripsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Thao tác với “Hà Nội”/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Nhân bản/ }));
    return screen.getByRole('dialog');
  };
  const type = (field: HTMLElement, value: string) => {
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field);
  };

  it('expenses but no bookings: no shift option, no booking warning when the start moves', () => {
    let t = createTrip({ name: 'Hà Nội', startDate: '2099-03-01', endDate: '2099-03-03' });
    for (const date of ['2099-03-01', '2099-03-02', '2099-03-03'])
      t = addExpense(t, { date, amount: 100000, category: 'food', paymentMethod: 'cash' });
    useTrips.setState({ trips: [t], hydrated: true });
    const dlg = open();
    type(within(dlg).getByLabelText('Ngày bắt đầu'), '10/04/2099');
    expect(within(dlg).queryByText(/^Dời cả/)).toBeNull();
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(useTrips.getState().trips).toHaveLength(2); // no warning step
  });

  it('a start change keeps the length the user set, not the original one', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    const dlg = open();
    const end = within(dlg).getByLabelText('Ngày kết thúc') as HTMLInputElement;
    type(end, '02/03/2099'); // 2 days instead of 3
    type(within(dlg).getByLabelText('Ngày bắt đầu'), '10/03/2099');
    expect(end.value).toBe('11/03/2099');
  });

  it('bookings but no linked expense: no empty "Chế độ nhân bản" group', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    const dlg = open();
    expect(within(dlg).queryByRole('group', { name: 'Chế độ nhân bản' })).toBeNull();
  });

  it('a kept expense spread past a shortened end is counted outside the range', () => {
    // The kept hotel expense starts 01/03 and is spread over 2 nights (01–02/03).
    useTrips.setState({ trips: [withHotel(true)], hydrated: true });
    const dlg = open();
    fireEvent.click(within(dlg).getByRole('radio', { name: /Giữ các khoản đã ghi chi/ }));
    type(within(dlg).getByLabelText('Ngày kết thúc'), '01/03/2099');
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(within(dlg).getByRole('alert').textContent).toContain('1 khoản ghi chi');
  });

  it('confirming copies the trip as it is now, not as it was when the dialog opened', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    const dlg = open();
    // A pull brings in a booking added on another device while the dialog is open.
    act(() => {
      useTrips.setState((st) => ({
        trips: st.trips.map((t) =>
          addBooking(t, { type: 'bus', title: 'Xe khách', start: '2099-03-02T06:30' }),
        ),
      }));
    });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Nhân bản' }));
    expect(useTrips.getState().trips[1]!.bookings.map((b) => b.title)).toContain('Xe khách');
  });

  it('closes when the trip is deleted while the dialog is open', () => {
    useTrips.setState({ trips: [withHotel(false)], hydrated: true });
    open();
    act(() => {
      useTrips.setState({ trips: [] });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
