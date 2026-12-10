// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingDays, bookingSpreadDays } from '../../lib/bookingSpread';
import { expenseGroup, isFixed } from '../../lib/expenseGroups';
import { createTrip } from '../../store/tripOps';
import { dismissToast } from '../../store/toast';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, Expense, Trip } from '../../types/trip';
import { spreadUnitOf } from '../bookings/bookingExpense';
import { BudgetReport } from './BudgetReport';
import { ExpenseForm } from './ExpenseForm';
import { ExpensesView } from './ExpensesView';

/**
 * Expense groups (owner-approved mockup expense-groups.html) and decisions #7 / #8.
 * Trip 15–18/01/2026; today 16/01 unless a test says otherwise. Data invented.
 */
const exp = (over: Partial<Expense> & { id: string; amount: number }): Expense => ({
  date: '2026-01-15',
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

const room: Booking = {
  id: 'meek',
  type: 'hotel',
  title: 'Meek House',
  start: '2026-01-15T14:00',
  end: '2026-01-18T12:00',
  cost: 1_800_000,
};

const EXPENSES = [
  exp({ id: 'flight', amount: 3_000_000, date: '2026-01-02', note: 'Vé máy bay' }),
  exp({ id: 'room', amount: 1_800_000, note: 'Meek House', bookingId: 'meek', spreadDays: 3 }),
  exp({ id: 'bus', amount: 640_000, note: 'Xe đi', fixed: true }),
  exp({ id: 'food', amount: 200_000, note: 'Bánh căn' }),
  exp({ id: 'lunch', amount: 250_000, date: '2026-01-16', note: 'Ăn trưa' }),
];

function seed(patch: Partial<Trip> = {}): Trip {
  const trip = {
    ...createTrip({ name: 'Đà Lạt', startDate: '2026-01-15', endDate: '2026-01-18' }),
    bookings: [room],
    expenses: EXPENSES,
    budget: 8_500_000,
    ...patch,
  };
  act(() => {
    useTrips.setState({ trips: [trip], hydrated: true });
  });
  return trip;
}
const stored = (): Trip => useTrips.getState().trips[0]!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-16T09:00:00+07:00'));
  stubMatchMedia(false);
  stubDialog();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
});

describe('groups', () => {
  const range = { startDate: '2026-01-15', endDate: '2026-01-18' };

  it('fixed: the stored flag wins; without one, a booking link means fixed', () => {
    expect(isFixed({ bookingId: 'b' })).toBe(true);
    expect(isFixed({ bookingId: 'b', fixed: false })).toBe(false);
    expect(isFixed({ fixed: true })).toBe(true);
    expect(isFixed({})).toBe(false);
  });

  it('by the entry date: outside the trip only when not fixed', () => {
    expect(expenseGroup(EXPENSES[0]!, range)).toBe('outside');
    expect(expenseGroup({ ...EXPENSES[0]!, fixed: true }, range)).toBe('fixed');
    expect(expenseGroup(EXPENSES[3]!, range)).toBe('variable');
    // A spread past the return does not move the entry: its own date decides.
    expect(expenseGroup({ ...EXPENSES[3]!, date: '2026-01-18', spreadDays: 5 }, range)).toBe(
      'variable',
    );
  });
});

describe('decision #7: rental days', () => {
  const rental = (start: string, end?: string) => ({ type: 'rental' as const, start, end });

  it.each([
    ['2026-01-15T08:00', '2026-01-17T08:00', 2],
    ['2026-01-15T08:00', '2026-01-17T10:00', 3],
    ['2026-01-15T08:00', '2026-01-15T20:00', 1],
    ['2026-01-15T08:00', '2026-01-15T06:00', 1], // return before pick-up: never 0
    ['2026-01-15', '2026-01-17', 3], // no times: days of use, both ends
    ['2026-01-15T08:00', '2026-01-17', 3], // one time only: the same
  ])('%s → %s = %i days', (start, end, days) => {
    expect(bookingDays(rental(start, end))).toBe(days);
  });

  it('a hotel counts nights; no end = 0; the spread is capped, the count is not', () => {
    expect(bookingDays(room)).toBe(3);
    expect(bookingDays({ type: 'hotel', start: '2026-01-15' })).toBe(0);
    const long = rental('2026-01-01T08:00', '2026-04-01T08:00');
    expect(bookingDays(long)).toBe(90);
    expect(bookingSpreadDays(long)).toBe(60);
  });
});

describe('decision #8: one unit helper', () => {
  it('linked: by the booking type; unlinked: by the category', () => {
    const bookings = [room, { id: 'car', type: 'rental' as const }];
    expect(spreadUnitOf({ category: 'transport', bookingId: 'meek' }, bookings)).toBe('đêm');
    expect(spreadUnitOf({ category: 'stay', bookingId: 'car' }, bookings)).toBe('ngày');
    expect(spreadUnitOf({ category: 'stay' }, bookings)).toBe('đêm');
    expect(spreadUnitOf({ category: 'stay', bookingId: 'gone' }, bookings)).toBe('đêm');
    expect(spreadUnitOf({ category: 'transport' }, bookings)).toBe('ngày');
  });
});

describe('"Tổng quan chi tiêu": group buttons and pills', () => {
  const openReport = () => fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
  const groups = () => screen.getByRole('group', { name: 'Nhóm chi tiêu' });

  it('three buttons with totals that add up to "Đã chi"; full names read out', () => {
    render(<BudgetReport trip={seed()} />);
    openReport();
    const buttons = within(groups()).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Cố định2,4tr',
      'Phát sinh450k',
      'Ngoài KH3tr',
    ]);
    expect(
      within(groups()).getByRole('button', { name: 'Ngoài kế hoạch 3.000.000đ' }),
    ).toBeDefined();
    for (const b of buttons) expect(b.getAttribute('aria-pressed')).toBe('false');
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    // Variable only: 200k on 15/01 — not the room, the bus or the flight.
    expect(card.textContent).toContain('Phát sinh mỗi ngày200k/ngày');
  });

  it('a tap toggles the list\'s "Nhóm" filter; a second tap clears it', () => {
    render(<ExpensesView trip={seed()} onAdd={() => {}} onEdit={() => {}} />);
    openReport();
    // Every day open, so the rows are on screen.
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    fireEvent.click(within(groups()).getByRole('button', { name: /^Cố định/ }));
    expect(
      within(groups())
        .getByRole('button', { name: /^Cố định/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    const filters = screen.getByTestId('expense-filters');
    const chip = within(filters).getByRole('button', { name: 'Cố định' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    const titles = () => screen.getAllByTestId('expense-title').map((t) => t.textContent);
    expect(titles().sort()).toEqual(['Meek House', 'Xe đi']);
    fireEvent.click(within(groups()).getByRole('button', { name: /^Cố định/ }));
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(titles()).toContain('Ăn trưa');
    // The filter chip drives the same state.
    fireEvent.click(within(filters).getByRole('button', { name: 'Ngoài kế hoạch' }));
    expect(
      within(groups())
        .getByRole('button', { name: /^Ngoài kế hoạch/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    // A filter opens the "Ngoài kế hoạch" block.
    expect(titles()).toEqual(['Vé máy bay']);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    // "Mở tất cả" opened the "Ngoài ngày chuyến đi" block too: every row is on screen.
    expect(screen.getAllByTestId('expense-title')).toHaveLength(5);
  });

  it('"Cố định" chip with a pin on fixed rows only', () => {
    render(<ExpensesView trip={seed()} onAdd={() => {}} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    const row = (id: string) => document.querySelector<HTMLElement>(`[data-reveal-id="${id}"]`)!;
    for (const id of ['room', 'bus']) {
      expect(row(id).textContent).toContain('Cố định');
      expect(row(id).querySelector('svg.lucide-pin')).not.toBeNull();
    }
    expect(row('food').textContent).not.toContain('Cố định');
    // A hotel's entry counts nights.
    expect(row('room').textContent).toContain('Chia 3 đêm · 600k/đêm');
  });

  it('before the trip: what is left ÷ trip days; over budget in words', () => {
    vi.setSystemTime(new Date('2026-01-10T09:00:00+07:00'));
    const { unmount } = render(<BudgetReport trip={seed()} />);
    openReport();
    let card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    // 8,5tr − 5,89tr = 2,61tr ÷ 4.
    expect(card.textContent).toContain('Mỗi ngày được tiêu~653k');
    expect(card.textContent).toContain('còn 2,6tr ÷ 4 ngày · từ 15/01');
    unmount();
    render(<BudgetReport trip={seed({ budget: 5_000_000 })} />);
    openReport();
    card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card.textContent).toContain('Mỗi ngày được tiêuĐã vượt');
    expect(card.textContent).toContain('vượt ngân sách 890k · từ 15/01');
  });

  it('after the trip: fixed and outside costs that use up the budget leave 0đ/ngày', () => {
    vi.setSystemTime(new Date('2026-01-20T09:00:00+07:00'));
    render(<BudgetReport trip={seed({ budget: 5_000_000 })} />);
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card.textContent).toContain('Phát sinh mỗi ngày113k/ngày'); // 450k ÷ 4
    expect(card.textContent).toContain('450k ÷ 4 ngày');
    expect(card.textContent).toContain('So với ngân sách0đ/ngày');
    expect(card.textContent).toContain('cố định và ngoài kế hoạch đã dùng hết ngân sách');
  });

  it('after the trip: parts spread past the return are left out, and the note says so', () => {
    vi.setSystemTime(new Date('2026-01-25T09:00:00+07:00'));
    const rent = exp({ id: 'rent', amount: 900_000, date: '2026-01-18', spreadDays: 3 });
    render(<BudgetReport trip={seed({ expenses: [rent] })} />);
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card.textContent).toContain('Phát sinh mỗi ngày75k/ngày');
    expect(card.textContent).toContain('300k ÷ 4 ngày · không tính 600k chia sau ngày về');
  });
});

describe('ExpenseForm: "Khoản cố định"', () => {
  const box = () => screen.getByRole('checkbox', { name: /Khoản cố định/ });
  const save = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('a new entry starts unticked; ticked it is stored fixed', () => {
    const trip = seed({ expenses: [] });
    render(<ExpenseForm trip={trip} prefill={{}} onClose={() => {}} />);
    expect((box() as HTMLInputElement).checked).toBe(false);
    expect(box().getAttribute('aria-describedby')).toBe('exp-fixed-hint');
    expect(document.getElementById('exp-fixed-hint')!.textContent).toContain(
      'Không tick: khoản này thuộc nhóm Phát sinh.',
    );
    fireEvent.change(screen.getByLabelText('Số tiền'), { target: { value: '3tr' } });
    fireEvent.click(box());
    save('Ghi lại');
    expect(stored().expenses[0]!.fixed).toBe(true);
  });

  it('unticked, the hint names the group the date gives', () => {
    const trip = seed();
    render(<ExpenseForm trip={trip} prefill={{ edit: trip.expenses[0] }} onClose={() => {}} />);
    expect(document.getElementById('exp-fixed-hint')!.textContent).toContain(
      'thuộc nhóm Ngoài kế hoạch vì ngày trước chuyến',
    );
  });

  it('an entry from a booking comes ticked; unticking it is stored as false', () => {
    const trip = seed();
    render(<ExpenseForm trip={trip} prefill={{ edit: trip.expenses[1] }} onClose={() => {}} />);
    expect((box() as HTMLInputElement).checked).toBe(true);
    expect(document.getElementById('exp-fixed-hint')!.textContent).toContain(
      'Khoản ghi từ Đặt chỗ được tick sẵn.',
    );
    // The unit follows the booking: a hotel counts nights.
    expect(screen.getByText('đêm')).toBeDefined();
    fireEvent.click(box());
    save('Lưu thay đổi');
    expect(stored().expenses[1]).toMatchObject({ bookingId: 'meek', fixed: false });
  });

  it('an unlinked entry unticked stores no flag', () => {
    const trip = seed();
    render(<ExpenseForm trip={trip} prefill={{ edit: trip.expenses[2] }} onClose={() => {}} />);
    fireEvent.click(box());
    save('Lưu thay đổi');
    expect(stored().expenses[2]!.fixed).toBeUndefined();
  });
});
