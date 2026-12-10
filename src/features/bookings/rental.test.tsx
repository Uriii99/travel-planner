// @vitest-environment jsdom
/**
 * "Thuê xe" booking type + spreading a booking's cost over its days (owner-approved mockup
 * booking-rental-split.html, list option A). Đà Lạt 15–18/01, today 16/01. All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../store/toast';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import { LIMITS } from '../../types/limits';
import type { Booking, Expense, Trip } from '../../types/trip';
import { BudgetReport } from '../expenses/BudgetReport';
import { ExpenseForm } from '../expenses/ExpenseForm';
import { ExpensesView } from '../expenses/ExpensesView';
import { BookingForm } from './BookingForm';
import { BookingsView } from './BookingsView';
import { bookingEventLabel, bookingEventsOn } from './bookingTimeline';

const RENTAL: Booking = {
  id: 'car',
  type: 'rental',
  title: 'Thuê xe AB',
  start: '2026-01-15T08:00',
  end: '2026-01-17T18:00',
  cost: 390_000,
};
const HOTEL: Booking = {
  id: 'meek',
  type: 'hotel',
  title: 'Meek House',
  start: '2026-01-15T14:00',
  end: '2026-01-18T12:00',
  cost: 1_800_000,
};
const e = (id: string, date: string, amount: number, over: Partial<Expense> = {}): Expense => ({
  id,
  date,
  amount,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: `${date}T10:00:00.000Z`,
  ...over,
});
const EXPENSES: Expense[] = [
  e('x-meek', '2026-01-15', 1_800_000, {
    category: 'stay',
    note: 'Meek House',
    bookingId: 'meek',
    spreadDays: 3,
  }),
  e('x-car', '2026-01-15', 390_000, {
    category: 'transport',
    note: 'Thuê xe AB',
    bookingId: 'car',
    spreadDays: 3,
  }),
  e('x-lunch', '2026-01-16', 250_000, { note: 'Ăn trưa' }),
];

function seed(patch: Partial<Trip> = {}): Trip {
  const trip = {
    ...createTrip({ name: 'Đà Lạt', startDate: '2026-01-15', endDate: '2026-01-18' }),
    budget: 8_500_000,
    bookings: [HOTEL, RENTAL],
    expenses: EXPENSES,
    ...patch,
  };
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}
/** DateInput commits on blur. */
const typeDate = (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const stored = (): Trip => useTrips.getState().trips[0]!;
const toast = () => useToast.getState().toast;
function LiveBookings() {
  const trip = useTrips((s) => s.trips[0]!);
  return <BookingsView trip={trip} />;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-16T09:00:00+07:00'));
  stubMatchMedia(false);
  stubDialog();
});
afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
});

describe('Thuê xe — booking form, card, timeline', () => {
  it('form: "Nhận xe / Trả xe" and how the price will be spread', () => {
    render(<BookingForm trip={seed()} onSave={() => {}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thuê xe' }));
    expect(screen.getByLabelText('Nhận xe — ngày')).toBeDefined();
    expect(screen.getByLabelText('Trả xe — ngày')).toBeDefined();
    expect(screen.getByText('Nơi nhận xe')).toBeDefined();
    typeDate(screen.getByLabelText('Nhận xe — ngày'), '15/01/2026');
    typeDate(screen.getByLabelText('Trả xe — ngày'), '17/01/2026');
    fireEvent.change(screen.getByLabelText(/Giá thuê/), { target: { value: '390k' } });
    // Decision #7: both ends have a time (08:00 by default) — 48 h is 2 days of use.
    expect(screen.getByTestId('spread-hint').textContent).toBe(
      'Khi ghi chi, sẽ chia 2 ngày (15/01–16/01) · 195k/ngày',
    );
    // Returned two hours later: a third 24-hour block has started.
    const back = screen.getByLabelText('Trả xe — giờ');
    fireEvent.change(back, { target: { value: '10:00' } });
    fireEvent.blur(back);
    expect(screen.getByTestId('spread-hint').textContent).toBe(
      'Khi ghi chi, sẽ chia 3 ngày (15/01–17/01) · 130k/ngày',
    );
  });

  it('card: pick-up / return times and days of use', () => {
    seed();
    render(<LiveBookings />);
    const card = screen.getByRole('article', { name: 'Thuê xe AB' });
    expect(within(card).getByTestId('stay-times').textContent).toBe('Nhận xe 08:00 · Trả 18:00');
    expect(card.textContent).toContain('· 3 ngày');
  });

  it('timeline: "Nhận xe" on the pick-up day, "Trả xe" on the return day', () => {
    expect(bookingEventsOn([RENTAL], '2026-01-15').map(bookingEventLabel)).toEqual(['Nhận xe']);
    expect(bookingEventsOn([RENTAL], '2026-01-16')).toEqual([]);
    expect(bookingEventsOn([RENTAL], '2026-01-17').map(bookingEventLabel)).toEqual(['Trả xe']);
  });
});

describe('booking ↔ linked expense', () => {
  it('editing the booking updates the entry, with undo of both', () => {
    seed();
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    typeDate(within(dialog).getByLabelText('Trả xe — ngày'), '18/01/2026');
    fireEvent.change(within(dialog).getByLabelText(/Giá thuê/), { target: { value: '520k' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      amount: 520_000,
      spreadDays: 4,
    });
    expect(toast()!.message).toBe('Đã cập nhật khoản chi 390.000đ → 520.000đ · chia 4 ngày');
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.find((b) => b.id === 'car')).toEqual(RENTAL);
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      amount: 390_000,
      spreadDays: 3,
    });
  });

  it('editing only the note says nothing', () => {
    seed();
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Ghi chú/), { target: { value: 'cọc 130k' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(toast()).toBeNull();
  });

  it('removing the price keeps the entry unlinked and offers "Xóa luôn"', () => {
    seed();
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Giá thuê/), { target: { value: '' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(toast()!.message).toBe('Đã bỏ giá. Khoản chi 390.000đ vẫn giữ');
    expect(stored().expenses.find((x) => x.id === 'x-car')!.bookingId).toBeUndefined();
    act(() => {
      toast()!.action!.onClick();
    });
    expect(stored().expenses.some((x) => x.id === 'x-car')).toBe(false);
  });

  // Decision #6 C: the money may really be spent — the entry stays, unlinked and fixed.
  it('deleting the booking keeps its entry; undo brings the booking back and relinks', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    expect(stored().bookings.map((b) => b.id)).toEqual(['meek']);
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      bookingId: undefined,
      fixed: true,
      amount: 390_000,
    });
    expect(toast()!.message).toBe('Đã xóa “Thuê xe AB”. Khoản chi 390.000đ vẫn giữ');
    expect(toast()!.action!.label).toBe('Xóa luôn');
    act(() => {
      toast()!.undo!();
    });
    expect(
      stored()
        .bookings.map((b) => b.id)
        .sort(),
    ).toEqual(['car', 'meek']);
    // Relinked exactly as it was: the flag unlinking added goes again (review PR #70).
    expect(stored().expenses.find((x) => x.id === 'x-car')).toEqual(EXPENSES[1]);
  });

  it('"Xóa luôn" deletes the kept entry; undo still brings both back', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    const undo = toast()!.undo!;
    act(() => {
      toast()!.action!.onClick();
    });
    expect(stored().expenses.some((x) => x.id === 'x-car')).toBe(false);
    act(() => {
      undo();
    });
    expect(stored().bookings.some((b) => b.id === 'car')).toBe(true);
    expect(stored().expenses.find((x) => x.id === 'x-car')).toEqual(EXPENSES[1]);
  });

  it('"Xóa luôn" leaves an entry relinked meanwhile alone', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    const xoaLuon = toast()!.action!.onClick;
    act(() => {
      toast()!.undo!();
    });
    act(() => {
      xoaLuon();
    });
    expect(stored().expenses.some((x) => x.id === 'x-car')).toBe(true);
  });
});

describe('review PR #64 — batch delete and a full expense list', () => {
  it('a batch delete names all the money it took', () => {
    seed({
      expenses: [
        ...EXPENSES,
        e('x-meek2', '2026-01-15', 600_000, { bookingId: 'meek', category: 'stay' }),
      ],
    });
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Meek House' }));
    });
    expect(toast()!.message).toBe('Đã xóa 2 đặt chỗ. 3 khoản chi 2.790.000đ vẫn giữ');
    // "Xóa luôn" takes every entry the batch kept.
    act(() => {
      toast()!.action!.onClick();
    });
    expect(stored().expenses.filter((x) => ['x-car', 'x-meek', 'x-meek2'].includes(x.id))).toEqual(
      [],
    );
  });

  it('undo that cannot bring the expense back says so', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    const undo = toast()!.undo!;
    act(() => {
      toast()!.action!.onClick(); // "Xóa luôn"
    });
    // The expense list fills up meanwhile (sync).
    const full = Array.from({ length: LIMITS.expenses - stored().expenses.length }, (_, i) =>
      e(`f${i}`, '2026-01-16', 1000),
    );
    act(() => {
      useTrips.setState({ trips: [{ ...stored(), expenses: [...stored().expenses, ...full] }] });
    });
    act(() => {
      undo();
    });
    expect(stored().bookings.some((b) => b.id === 'car')).toBe(true);
    expect(toast()!.message).toBe(
      'Không khôi phục được khoản chi 390.000đ — đã đủ số khoản chi tối đa',
    );
  });
});

describe('review PR #64 round 2 — undo and a booking deleted meanwhile', () => {
  const edit = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    return () =>
      act(() => {
        fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
      });
  };

  it('a price cleared by mistake: undo brings back the price AND the link', () => {
    seed();
    render(<LiveBookings />);
    edit((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '' } }),
    )();
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBe(390_000);
    // Relinked exactly as it was: the flag unlinking added goes again (review PR #70).
    expect(stored().expenses.find((x) => x.id === 'x-car')).toEqual(EXPENSES[1]);
  });

  it('undo keeps a hand edit of the entry made after the booking edit', () => {
    seed();
    render(<LiveBookings />);
    edit((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '520k' } }),
    )();
    const undo = toast()!.undo!;
    act(() => {
      useTrips.setState({
        trips: [
          {
            ...stored(),
            expenses: stored().expenses.map((x) =>
              x.id === 'x-car' ? { ...x, amount: 450_000, paymentMethod: 'card' as const } : x,
            ),
          },
        ],
      });
    });
    act(() => {
      undo();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBe(390_000);
    // The whole hand edit survives, the amount included (review PR #64 round 3).
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      amount: 450_000,
      paymentMethod: 'card',
      spreadDays: 3,
    });
  });

  it('Bookings tab: saving a booking deleted meanwhile says so and changes nothing', () => {
    seed();
    render(<LiveBookings />);
    const save = edit((d) =>
      fireEvent.change(within(d).getByLabelText(/Ghi chú/), { target: { value: 'x' } }),
    );
    act(() => {
      useTrips.setState({
        trips: [{ ...stored(), bookings: stored().bookings.filter((b) => b.id !== 'car') }],
      });
    });
    const before = stored();
    save();
    expect(stored()).toBe(before);
    expect(toast()!.message).toBe('Không lưu được — đặt chỗ này đã bị xóa');
  });
});

describe('review PR #64 round 3 — undo of a delete, spread past the trip', () => {
  it('undo when the booking is already back says nothing about lost money', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    const undo = toast()!.undo!;
    act(() => {
      // a sync brings the booking back (its expense not yet)
      useTrips.setState({ trips: [{ ...stored(), bookings: [...stored().bookings, RENTAL] }] });
    });
    dismissToast();
    act(() => {
      undo();
    });
    expect(toast()).toBeNull();
    // …and its expense comes back with it (review PR #64 round 8).
    expect(stored().expenses.some((x) => x.id === 'x-car')).toBe(true);
  });

  it('booking cap full: the message names the money that stays out too', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    const undo = toast()!.undo!;
    const many = Array.from({ length: LIMITS.bookings - stored().bookings.length }, (_, i) => ({
      ...RENTAL,
      id: `f${i}`,
      cost: undefined,
    }));
    act(() => {
      useTrips.setState({ trips: [{ ...stored(), bookings: [...stored().bookings, ...many] }] });
    });
    act(() => {
      undo();
    });
    expect(toast()!.message).toBe(
      'Không hoàn tác được — đã đủ số đặt chỗ tối đa (khoản chi 390.000đ cũng chưa khôi phục)',
    );
  }, 20_000);

  it('expense form: a spread running past the return day says so', () => {
    const trip = seed();
    render(<ExpenseForm trip={trip} prefill={{ edit: EXPENSES[0] }} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Chia đều cho'), { target: { value: '6' } });
    expect(screen.getByText(/15\/01–20\/01 · 300k\/đêm · quá ngày về 18\/01/)).toBeDefined();
  });
});

describe('review PR #64 round 4', () => {
  const editRental = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
  };

  it('undo refuses once the booking was edited again, keeping that edit', () => {
    seed();
    render(<LiveBookings />);
    editRental((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '520k' } }),
    );
    const undo = toast()!.undo!;
    // a second edit that does not move the entry shows no new toast
    editRental((d) =>
      fireEvent.change(within(d).getByLabelText(/Mã hợp đồng/), { target: { value: 'HD-9' } }),
    );
    act(() => {
      undo();
    });
    expect(stored().bookings.find((b) => b.id === 'car')).toMatchObject({
      cost: 520_000,
      code: 'HD-9',
    });
    expect(toast()!.message).toBe('Không hoàn tác được — đặt chỗ đã được sửa tiếp');
  });

  it('undo of a removed price relinks the entry even after a hand edit', () => {
    seed();
    render(<LiveBookings />);
    editRental((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '' } }),
    );
    const undo = toast()!.undo!;
    act(() => {
      useTrips.setState({
        trips: [
          {
            ...stored(),
            expenses: stored().expenses.map((x) =>
              x.id === 'x-car' ? { ...x, amount: 400_000 } : x,
            ),
          },
        ],
      });
    });
    act(() => {
      undo();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBe(390_000);
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      amount: 400_000,
      bookingId: 'car',
    });
  });

  it('a stay logged by hand reads "đêm" too', () => {
    const trip = seed({
      expenses: [e('h', '2026-01-15', 600_000, { category: 'stay', spreadDays: 3 })],
    });
    render(<ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    expect(screen.getByText(/Chia 3 đêm · 200k\/đêm/)).toBeDefined();
  });

  it('booking form: no spread hint when editing a booking that was never logged', () => {
    const trip = seed({ expenses: [] });
    render(<BookingForm trip={trip} initial={RENTAL} onSave={() => {}} onClose={() => {}} />);
    expect(screen.queryByTestId('spread-hint')).toBeNull();
    cleanup();
    render(<BookingForm trip={seed()} initial={RENTAL} onSave={() => {}} onClose={() => {}} />);
    expect(screen.getByTestId('spread-hint').textContent).toContain('Chia 3 ngày');
  });
});

describe('review PR #64 round 5', () => {
  it('a stay longer than the 60-day cap says so in the hint', () => {
    render(<BookingForm trip={seed()} onSave={() => {}} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Thuê xe' }));
    typeDate(screen.getByLabelText('Nhận xe — ngày'), '01/01/2026');
    typeDate(screen.getByLabelText('Trả xe — ngày'), '11/03/2026'); // 70 days
    fireEvent.change(screen.getByLabelText(/Giá thuê/), { target: { value: '6tr' } });
    expect(screen.getByTestId('spread-hint').textContent).toContain(
      'chia 60 ngày (01/01–01/03) · 100k/ngày · chỉ chia tối đa 60 ngày',
    );
  });

  it('a share under 1đ never reads "~0đ"', () => {
    const trip = seed({ expenses: [e('tiny', '2026-01-15', 5, { spreadDays: 10 })] });
    render(<ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    expect(screen.getByText(/Chia 10 ngày · dưới 1đ\/ngày/)).toBeDefined();
  });
});

describe('Chi tiêu tab — list option A + spread "Hôm nay"', () => {
  it('each payment stays one row on the day paid, with a "Chia N" chip', () => {
    const trip = seed();
    render(<ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    const rows = screen.getAllByTestId('expense-title').map((t) => t.closest('li')!);
    expect(rows).toHaveLength(3);
    const meek = rows.find((r) => r.textContent!.includes('Meek House'))!;
    expect(meek.textContent).toContain('Chia 3 đêm · 600k/đêm');
    expect(meek.textContent).toContain('1.800.000');
    const car = rows.find((r) => r.textContent!.includes('Thuê xe AB'))!;
    expect(car.textContent).toContain('Chia 3 ngày · 130k/ngày');
  });

  it('"Hôm nay" = today’s share (980k) and names where the spread part comes from', () => {
    render(<BudgetReport trip={seed()} />);
    expect(screen.getByTestId('spent-today').textContent).toBe('980.000đ');
    expect(screen.getByTestId('spread-today').textContent).toBe(
      'gồm 730k chia từ Meek House, Thuê xe AB',
    );
  });

  it('expense form: "Chia đều cho" saves N days; 1 clears it; out of range blocks save', () => {
    const trip = seed();
    const { unmount } = render(
      <ExpenseForm trip={trip} prefill={{ edit: EXPENSES[1] }} onClose={() => {}} />,
    );
    const field = screen.getByLabelText('Chia đều cho');
    expect((field as HTMLInputElement).value).toBe('3');
    expect(screen.getByText('15/01–17/01 · 130k/ngày')).toBeDefined();
    // Review PR #64: a linked entry says its fields follow the booking.
    expect(screen.getByText(/Khoản này đi theo đặt chỗ “Thuê xe AB”/)).toBeDefined();
    fireEvent.change(field, { target: { value: '61' } });
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.change(field, { target: { value: '1' } });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(stored().expenses.find((x) => x.id === 'x-car')!.spreadDays).toBeUndefined();
    expect(stored().expenses.find((x) => x.id === 'x-car')!.bookingId).toBe('car');
    unmount();
  });
});

describe('review PR #64 round 6', () => {
  const editRental = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
  };

  it('undo after a note-only hand edit still puts the amount and spread back', () => {
    seed();
    render(<LiveBookings />);
    editRental((d) => {
      typeDate(within(d).getByLabelText('Trả xe — ngày'), '18/01/2026');
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '520k' } });
    });
    const undo = toast()!.undo!;
    act(() => {
      useTrips.setState({
        trips: [
          {
            ...stored(),
            expenses: stored().expenses.map((x) =>
              x.id === 'x-car' ? { ...x, note: 'xe số 2' } : x,
            ),
          },
        ],
      });
    });
    act(() => {
      undo();
    });
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      amount: 390_000,
      spreadDays: 3,
      note: 'xe số 2',
    });
  });

  it('a booking edit keeps an amount set by hand on the entry', () => {
    seed({
      expenses: EXPENSES.map((x) => (x.id === 'x-car' ? { ...x, amount: 350_000 } : x)),
    });
    render(<LiveBookings />);
    editRental((d) => typeDate(within(d).getByLabelText('Trả xe — ngày'), '18/01/2026'));
    expect(stored().expenses.find((x) => x.id === 'x-car')).toMatchObject({
      amount: 350_000,
      spreadDays: 4,
    });
  });

  it('report: a day after the trip (spread past the return) is flagged "Ngoài ngày chuyến đi"', () => {
    const trip = seed({
      expenses: [e('late', '2026-01-17', 400_000, { category: 'transport', spreadDays: 4 })],
    });
    render(<BudgetReport trip={trip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const day = (label: string) => screen.getByText(label).closest('button')!;
    expect(day('Thứ 3, 20/01').textContent).toContain('Ngoài ngày chuyến đi');
    expect(day('Thứ 7, 17/01').textContent).not.toContain('Ngoài ngày chuyến đi');
  });
});

describe('review PR #64 round 7', () => {
  const editRental = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
  };
  const handPriced = () => EXPENSES.map((x) => (x.id === 'x-car' ? { ...x, amount: 300_000 } : x));

  it('edit form hint reads the hand-set amount that will be kept', () => {
    const trip = seed({ expenses: handPriced() });
    render(<BookingForm trip={trip} initial={RENTAL} onSave={() => {}} onClose={() => {}} />);
    typeDate(screen.getByLabelText('Trả xe — ngày'), '18/01/2026');
    expect(screen.getByTestId('spread-hint').textContent).toBe(
      'Chia 4 ngày (15/01–18/01) · 75k/ngày',
    );
  });

  it('a price change blocked by a hand-set amount says so', () => {
    seed({ expenses: handPriced() });
    render(<LiveBookings />);
    editRental((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '520k' } }),
    );
    expect(stored().expenses.find((x) => x.id === 'x-car')!.amount).toBe(300_000);
    expect(toast()!.message).toBe('Khoản chi 300.000đ giữ nguyên phần bạn đã tự sửa');
  });

  // Decision #8: a linked entry's unit comes from its booking — a rental filed under
  // "Lưu trú" still counts days, in the toast and in the list.
  it('the update toast names the unit by the booking type, like the list', () => {
    seed({
      expenses: EXPENSES.map((x) => (x.id === 'x-car' ? { ...x, category: 'stay' as const } : x)),
    });
    render(<LiveBookings />);
    editRental((d) => typeDate(within(d).getByLabelText('Trả xe — ngày'), '18/01/2026'));
    expect(toast()!.message).toBe('Đã cập nhật khoản chi 390.000đ · chia 4 ngày');
  });
});

describe('review PR #70 round 3', () => {
  const editRental = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
  };

  it('a legacy linked entry opened in the form keeps its booking split when saved', () => {
    const legacy = EXPENSES.map((x) => (x.id === 'x-meek' ? { ...x, spreadDays: undefined } : x));
    const trip = seed({ expenses: legacy });
    render(<ExpenseForm trip={trip} prefill={{ edit: trip.expenses[0] }} onClose={() => {}} />);
    expect((screen.getByLabelText('Chia đều cho') as HTMLInputElement).value).toBe('3');
    fireEvent.change(screen.getByLabelText('Ghi chú'), {
      target: { value: 'Meek House (đã trả)' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(stored().expenses[0]).toMatchObject({ spreadDays: 3, fixed: true });
  });

  it('undo of an edit that ADDED a price to a price-less linked booking keeps the link', () => {
    seed({
      bookings: [HOTEL, { ...RENTAL, cost: undefined }],
    });
    render(<LiveBookings />);
    editRental((d) => {
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '520k' } });
      typeDate(within(d).getByLabelText('Trả xe — ngày'), '18/01/2026');
    });
    expect(toast()!.undo).toBeDefined();
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBeUndefined();
    expect(stored().expenses.find((x) => x.id === 'x-car')).toEqual(EXPENSES[1]);
  });

  it('"Xóa luôn" after a booking delete says so, and Hoàn tác brings everything back', () => {
    seed();
    render(<LiveBookings />);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Xóa Thuê xe AB' }));
    });
    act(() => {
      toast()!.action!.onClick();
    });
    expect(toast()!.message).toBe('Đã xóa “Thuê xe AB” và khoản chi 390.000đ');
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.some((b) => b.id === 'car')).toBe(true);
    expect(stored().expenses.find((x) => x.id === 'x-car')).toEqual(EXPENSES[1]);
  });

  it('"Xóa luôn" after a price removal can be undone: entry, price and link come back', () => {
    seed();
    render(<LiveBookings />);
    editRental((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '' } }),
    );
    act(() => {
      toast()!.action!.onClick();
    });
    expect(stored().expenses.some((x) => x.id === 'x-car')).toBe(false);
    expect(toast()!.message).toBe('Đã bỏ giá và xóa khoản chi 390.000đ');
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBe(390_000);
    expect(stored().expenses.find((x) => x.id === 'x-car')).toEqual(EXPENSES[1]);
  });
});

describe('review PR #70 round 4', () => {
  const editRental = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
  };

  it('"Xóa luôn" after a price removal deletes every unlinked entry; Hoàn tác brings all back', () => {
    const dup = { ...EXPENSES[1]!, id: 'x-car2', amount: 100_000 };
    seed({ expenses: [...EXPENSES, dup] });
    render(<LiveBookings />);
    editRental((d) =>
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '' } }),
    );
    expect(toast()!.message).toBe('Đã bỏ giá. 2 khoản chi 490.000đ vẫn giữ');
    act(() => {
      toast()!.action!.onClick();
    });
    expect(stored().expenses.map((x) => x.id)).toEqual(['x-meek', 'x-lunch']);
    expect(toast()!.message).toBe('Đã bỏ giá và xóa khoản chi 490.000đ');
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBe(390_000);
    expect(stored().expenses).toEqual([...EXPENSES, dup]);
  });
});

describe('review PR #70 round 5', () => {
  const editRental = (patch: (dialog: HTMLElement) => void) => {
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    patch(dialog);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
  };

  it('undo still works after a sync pull re-delivers the place with its keys in another order', () => {
    seed({ bookings: [HOTEL, { ...RENTAL, place: { name: 'Bến xe', lat: 11.9, lng: 108.4 } }] });
    render(<LiveBookings />);
    editRental((d) => {
      fireEvent.change(within(d).getByLabelText(/Giá thuê/), { target: { value: '520k' } });
    });
    expect(toast()!.undo).toBeDefined();
    // The same booking, copied back by a pull: equal values, keys in server order.
    act(() => {
      useTrips.setState((st) => ({
        trips: st.trips.map((t) => ({
          ...t,
          bookings: t.bookings.map((b) =>
            b.id === 'car' ? { ...b, place: { lng: 108.4, lat: 11.9, name: 'Bến xe' } } : b,
          ),
        })),
      }));
    });
    act(() => {
      toast()!.undo!();
    });
    expect(stored().bookings.find((b) => b.id === 'car')!.cost).toBe(390_000);
    expect(toast()!.message).not.toContain('đã được sửa tiếp');
  });
});

describe('review PR #64 round 8', () => {
  const legacy = () =>
    EXPENSES.map((x) => (x.id === 'x-meek' ? { ...x, spreadDays: undefined } : x));

  it('a hotel logged before spreading: the edit form shows the split', () => {
    const trip = seed({ expenses: legacy() });
    render(<BookingForm trip={trip} initial={HOTEL} onSave={() => {}} onClose={() => {}} />);
    expect(screen.getByTestId('spread-hint').textContent).toContain('Chia 3 đêm');
  });

  it('…and moving its check-out spreads it, with the normal toast', () => {
    seed({ expenses: legacy() });
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Meek House' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    typeDate(within(dialog).getByLabelText('Trả phòng — ngày'), '19/01/2026');
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(stored().expenses.find((x) => x.id === 'x-meek')!.spreadDays).toBe(4);
    expect(toast()!.message).toBe('Đã cập nhật khoản chi 1.800.000đ · chia 4 đêm');
  });

  it('a split set to 1 in the expense form is kept when the stay moves (review PR #70)', () => {
    const trip = seed();
    const view = render(
      <ExpenseForm trip={trip} prefill={{ edit: trip.expenses[0] }} onClose={() => {}} />,
    );
    fireEvent.change(screen.getByLabelText('Chia đều cho'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    view.unmount();
    expect(stored().expenses.find((x) => x.id === 'x-meek')!.spreadDays).toBeUndefined();
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Meek House' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    // The form's hint reads what will really be saved: no split.
    expect(within(dialog).queryByTestId('spread-hint')).toBeNull();
    typeDate(within(dialog).getByLabelText('Trả phòng — ngày'), '19/01/2026');
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    expect(stored().expenses.find((x) => x.id === 'x-meek')!.spreadDays).toBeUndefined();
    expect(toast()!.message).toBe('Khoản chi 1.800.000đ giữ nguyên phần bạn đã tự sửa');
  });

  it('undo of a removed price relinks a duplicate too', () => {
    seed({ expenses: [...EXPENSES, { ...EXPENSES[1]!, id: 'x-car-2' }] });
    render(<LiveBookings />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa Thuê xe AB' }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    fireEvent.change(within(dialog).getByLabelText(/Giá thuê/), { target: { value: '' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    act(() => {
      toast()!.undo!();
    });
    const ids = stored()
      .expenses.filter((x) => x.bookingId === 'car')
      .map((x) => x.id);
    expect(ids).toEqual(['x-car', 'x-car-2']);
  });
});
