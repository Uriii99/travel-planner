// @vitest-environment jsdom
/**
 * GĐ 6 UI-3: primitives (Button, Chip, MoneyInput), the Chi tiêu tab (three numbers,
 * folded report with GĐ4 numbers, quick form focus + undo, "từ file"), Đặt chỗ (Sắp tới /
 * Đã qua, ticket stub, copy) and Chuẩn bị (sticky progress, packed last, docked add bar,
 * template message). All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { MoneyInput } from '../../components/MoneyInput';
import { nowInVietnamLocal } from '../../lib/dates';
import { budgetStats, byPaymentMethod } from '../../lib/expenseStats';
import { formatVnd, readMoney } from '../../lib/money';
import { Z } from '../../lib/z';
import { LIMITS } from '../../types/limits';
import { useTemplates } from '../../store/templates';
import { dismissToast, useToast } from '../../store/toast';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, ChecklistItem, Expense, Trip } from '../../types/trip';
import { splitBookings } from '../bookings/bookingTypes';
import { BookingsView } from '../bookings/BookingsView';
import { ChecklistView } from '../checklist/ChecklistView';
import { applyChecklistTemplate, checklistToTemplateItems } from '../../store/tripOps';
import { logBookingExpenseOnce } from '../bookings/bookingExpense';
import { BudgetReport } from './BudgetReport';
import { ExpenseForm } from './ExpenseForm';
import { ExpensesView } from './ExpensesView';

// Templates come from the server — keep the list in-memory for these tests.
vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

const NOW = new Date('2026-08-09T07:35:00+07:00'); // day 2 of an 08–10/08 trip

const exp = (over: Partial<Expense> & { id: string; amount: number }): Expense => ({
  date: '2026-08-09',
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-08-09T00:00:00.000Z',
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
function LiveChecklist() {
  const trip = useTrips((s) => s.trips[0]!);
  return <ChecklistView trip={trip} />;
}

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

describe('primitives', () => {
  it('Button: variants share a focus ring; loading blocks a second tap', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button variant="secondary" onClick={onClick}>
        Lưu
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Lưu' });
    expect(btn.getAttribute('type')).toBe('button'); // never submits a form by accident
    expect(btn.className).toContain('focus-visible:ring-2');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button loading onClick={onClick}>
        Lưu
      </Button>,
    );
    expect(btn).toHaveProperty('disabled', true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('Chip renders its text with a tone', () => {
    render(<Chip tone="amber">từ file</Chip>);
    expect(screen.getByText('từ file').className).toContain('bg-amber-50');
  });

  it('readMoney / MoneyInput: 50k, 1tr5, 2m and a live "= …đ" preview', () => {
    expect(readMoney('50k')).toEqual({ amount: 50_000, invalid: false });
    expect(readMoney('1tr5')).toEqual({ amount: 1_500_000, invalid: false });
    expect(readMoney('2m')).toEqual({ amount: 2_000_000, invalid: false });
    expect(readMoney('')).toEqual({ amount: null, invalid: false });
    expect(readMoney('abc').invalid).toBe(true);

    function Field() {
      const [v, setV] = useState('');
      return <MoneyInput id="m" ariaLabel="Số tiền" positive value={v} onChange={setV} />;
    }
    render(<Field />);
    const input = screen.getByLabelText('Số tiền');
    expect(input.getAttribute('inputmode')).toBe('decimal');
    const preview = () => document.getElementById(input.getAttribute('aria-describedby')!)!;
    fireEvent.change(input, { target: { value: '1tr5' } });
    expect(preview().textContent).toBe(`= ${formatVnd(1_500_000)}`);
    expect(preview().textContent).toBe('= 1.500.000đ');
    fireEvent.change(input, { target: { value: '2m' } });
    expect(preview().textContent).toBe('= 2.000.000đ');
    fireEvent.change(input, { target: { value: '0' } }); // positive: 0đ is not an amount
    expect(input.getAttribute('aria-invalid')).toBe('true');
    // Important modifier: must beat the caller's border-slate-300 / focus colour.
    expect(input.className).toContain('border-red-400!');
    fireEvent.change(input, { target: { value: 'năm chục' } });
    expect(preview().textContent).toMatch(/Chưa hiểu số tiền/);
  });
});

describe('Chi tiêu tab', () => {
  const expenses = [
    exp({ id: 'a', amount: 200_000, date: '2026-08-09' }),
    exp({ id: 'b', amount: 300_000, date: '2026-08-08', paymentMethod: 'transfer' }),
    exp({ id: 'c', amount: 1_000_000, date: '2026-08-08', category: 'stay', source: 'import' }),
  ];

  it('three numbers on top; the GĐ4 report stays folded until "Xem báo cáo"', () => {
    const trip = seed({ budget: 5_000_000, expenses });
    render(<BudgetReport trip={trip} />);
    expect(screen.getByTestId('spent-total').textContent).toBe('1.500.000đ');
    expect(screen.getByTestId('budget-left').textContent).toBe('Còn lại 3.500.000đ');
    expect(screen.getByTestId('spent-today').textContent).toBe('200.000đ');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('30');
    expect(screen.queryByText('Theo hình thức thanh toán')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    expect(screen.getByRole('button', { name: 'Thu gọn báo cáo' })).toBeDefined();
    // Same numbers as the GĐ4 functions.
    const s = budgetStats(trip.expenses, trip.budget, trip.startDate, trip.endDate, '2026-08-09');
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    // Day 2: only day 1 (08/08: 1,3tr) has ended — today's 200k is not in the average.
    expect(s.avgPerDay).toBe(1_300_000);
    expect(card.textContent).toContain('Phát sinh mỗi ngày1,3tr/ngày');
    // Mockup expense-groups §2: no "ngân sách ~X/ngày" — the budget includes fixed costs.
    expect(card.textContent).toContain('1 ngày đã qua');
    expect(card.textContent).not.toContain('ngân sách ~');
    expect(card.textContent).toContain('Từ nay mỗi ngày được tiêu~1,8tr');
    expect(card.textContent).toContain('Ngày 2/3 · còn 2 ngày, tính cả hôm nay');
    const pay = byPaymentMethod(trip.expenses);
    const block = screen.getByText('Theo hình thức thanh toán').parentElement!;
    expect(within(block).getByText('Chuyển khoản').nextSibling!.textContent).toBe(
      `${pay.transfer / 1000}k`,
    );
    expect(screen.getByText('Khoản chi lớn nhất')).toBeDefined();
    expect(screen.getByRole('button', { name: /Sao chép tóm tắt/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Xuất CSV/ })).toBeDefined();
  });

  it('the report has no per-category "Dự kiến" bars: the only budget is the total (PR review)', () => {
    const trip = seed({
      budget: 5_000_000,
      expenses,
      bookings: [{ id: 'b1', type: 'bus', title: 'Xe', start: '2026-08-08T07:00', cost: 640_000 }],
    });
    render(<BudgetReport trip={trip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    expect(screen.queryByText(/Dự kiến \(/)).toBeNull();
    expect(screen.getByTestId('budget-left').textContent).toBe('Còn lại 3.500.000đ');
  });

  it('average per day: whole trip ÷ trip days after it, a dash before it', () => {
    const trip = seed({ budget: 5_000_000, expenses });
    vi.setSystemTime(new Date('2026-08-11T09:00:00+07:00')); // the trip (08–10/08) is over
    const { unmount } = render(<BudgetReport trip={trip} />);
    let card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card.textContent).toContain('Phát sinh mỗi ngày500k/ngày');
    expect(card.textContent).toContain('1,5tr ÷ 3 ngày');
    expect(card.textContent).toContain('So với ngân sách~1,7tr/ngày');
    expect(card.textContent).toContain('thấp hơn ~1,2tr mỗi ngày');
    // Gone: the equation tiles, the "TB"/"Lớn nhất" prefixes, the largest-expense pill
    // (the top-5 list below already has it).
    expect(card.textContent).not.toMatch(/Tổng đã chi|TB |Lớn nhất|Khoản chi cao nhất/);
    unmount();
    vi.setSystemTime(new Date('2026-08-01T09:00:00+07:00')); // before the trip
    render(<BudgetReport trip={trip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' })); // folded before the trip
    card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card.textContent).toContain('Phát sinh mỗi ngày—có từ ngày 2 của chuyến');
    // What is left after what is already logged, over the trip days (3,5tr ÷ 3).
    expect(card.textContent).toContain('Mỗi ngày được tiêu~1,2tr');
    expect(card.textContent).toContain('còn 3,5tr ÷ 3 ngày · từ 08/08');
  });

  // Mockup v9 §7.3: every branch of the right pill, plus the future-dated note.
  it.each([
    [
      'B5 over budget: words, never a negative per-day',
      '2026-08-09T09:00:00+07:00',
      1_000_000,
      [exp({ id: 'x', amount: 1_200_000, date: '2026-08-08' })],
      ['Từ nay mỗi ngày được tiêuĐã vượt', 'vượt ngân sách 200k · Ngày 2/3'],
    ],
    [
      'B6 used up exactly',
      '2026-08-09T09:00:00+07:00',
      1_000_000,
      [exp({ id: 'x', amount: 1_000_000, date: '2026-08-08' })],
      ['Từ nay mỗi ngày được tiêu0đ', 'đã dùng hết ngân sách · Ngày 2/3'],
    ],
    [
      'B7 last day: today, no /ngày',
      '2026-08-10T09:00:00+07:00',
      5_000_000,
      [exp({ id: 'x', amount: 700_000, date: '2026-08-08' })],
      ['Hôm nay còn được tiêu~4,3tr', 'Ngày 3/3 · ngày cuối'],
    ],
    [
      'B4 future-dated: out of the average, noted',
      '2026-08-09T09:00:00+07:00',
      5_000_000,
      [
        exp({ id: 'x', amount: 600_000, date: '2026-08-08' }),
        exp({ id: 'y', amount: 500_000, date: '2026-08-10' }),
      ],
      ['600k/ngày', '1 ngày đã qua · chưa tính 500k của các ngày sau', '~2tr'],
    ],
    [
      'B1 day 1: no average yet',
      '2026-08-08T21:00:00+07:00',
      5_000_000,
      [exp({ id: 'x', amount: 600_000, date: '2026-08-08' })],
      [
        'Phát sinh mỗi ngày—có từ mai (cần 1 ngày đã qua)',
        'Ngày 1/3 · còn 3 ngày, tính cả hôm nay',
      ],
    ],
    [
      'B8 no budget: progress only',
      '2026-08-09T09:00:00+07:00',
      undefined,
      [exp({ id: 'x', amount: 600_000, date: '2026-08-08' })],
      ['1 ngày đã qua', 'Tiến độ chuyếnNgày 2/3', 'còn 2 ngày, tính cả hôm nay'],
    ],
    [
      'C2 after, over budget: "cao hơn" in words',
      '2026-08-11T09:00:00+07:00',
      3_000_000,
      [exp({ id: 'x', amount: 3_600_000, date: '2026-08-08' })],
      ['Phát sinh mỗi ngày1,2tr/ngày', 'cao hơn ~200k mỗi ngày'],
    ],
    [
      'C3 after, no budget: trip length',
      '2026-08-11T09:00:00+07:00',
      undefined,
      [exp({ id: 'x', amount: 600_000, date: '2026-08-08' })],
      ['Chuyến3 ngày', '08/08 – 10/08'],
    ],
  ] as const)('%s', (_name, now, budget, list, texts) => {
    vi.setSystemTime(new Date(now));
    render(<BudgetReport trip={seed({ budget, expenses: [...list] })} />);
    if (!screen.queryByRole('region', { name: 'Tổng quan chi tiêu' }))
      fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    for (const t of texts) expect(card.textContent).toContain(t);
    expect(card.textContent).not.toMatch(/-\d/); // no negative number anywhere
  });

  it('categories: whole-trip totals, then per day (newest first, today open, tap to open others)', () => {
    render(<BudgetReport trip={seed({ budget: 5_000_000, expenses })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    const whole = within(card).getByRole('heading', {
      name: 'Theo danh mục · cả chuyến',
    }).parentElement!;
    expect(whole.textContent).toContain('Lưu trú1tr · 67%');
    expect(whole.textContent).toContain('Ăn uống500k · 33%');

    const days = within(card).getAllByRole('button', { name: /\/08/ });
    expect(days.map((b) => b.textContent)).toEqual([
      expect.stringContaining('09/08'),
      expect.stringContaining('08/08'),
    ]);
    // NOW is 09/08 (in the trip): today starts open, the other day is one closed row.
    expect(days[0].getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(days[0].getAttribute('aria-controls')!)!.textContent).toBe(
      'Ăn uống200k · 100%',
    );
    expect(days[1].getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(days[1].getAttribute('aria-controls')!)).toBeNull();
    fireEvent.click(days[1]);
    expect(days[1].getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(days[1].getAttribute('aria-controls')!)!;
    expect(panel.textContent).toContain('Lưu trú1tr · 77%');
    expect(panel.textContent).toContain('Ăn uống300k · 23%');
  });

  it('a long trip shows the newest 5 days, the rest behind "Xem thêm N ngày"', () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      exp({ id: `d${i}`, amount: 100_000, date: `2026-08-0${i + 1}` }),
    );
    render(<BudgetReport trip={seed({ budget: 5_000_000, expenses: many })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const dayRows = () => screen.queryAllByRole('button', { name: /\/08.*100\.000đ/ });
    expect(dayRows()).toHaveLength(5);
    expect(dayRows()[0].textContent).toContain('07/08');
    const more = screen.getByRole('button', { name: /Xem thêm 2 ngày/ });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(dayRows()).toHaveLength(7);
    expect(more.textContent).toContain('Thu gọn');
    expect(more.getAttribute('aria-expanded')).toBe('true');
  });

  it('code review: planned costs alone no longer offer an empty report', () => {
    const trip = seed({
      budget: 5_000_000,
      bookings: [{ id: 'b1', type: 'bus', title: 'Xe', start: '2026-08-08T07:00', cost: 640_000 }],
    });
    render(<BudgetReport trip={trip} />);
    expect(screen.queryByRole('button', { name: 'Xem báo cáo' })).toBeNull();
  });

  it('code review: the average re-labels when the day changes with the app left open', () => {
    const trip = seed({ budget: 5_000_000, expenses });
    vi.setSystemTime(new Date('2026-08-07T22:00:00+07:00')); // the evening before the trip
    render(<BudgetReport trip={trip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const card = () => screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card().textContent).toContain('có từ ngày 2 của chuyến');
    vi.setSystemTime(new Date('2026-08-11T09:00:00+07:00')); // same trip object, after the trip
    // No re-render from outside, no data change — the clock alone (review PR #64).
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(card().textContent).toContain('1,5tr ÷ 3 ngày');
  });

  it('code review: a one-day trip before it starts does not promise a "day 2"', () => {
    const trip = seed({ startDate: '2026-08-12', endDate: '2026-08-12', expenses });
    render(<BudgetReport trip={trip} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    expect(card.textContent).toContain('Sẽ hiện khi chuyến đi kết thúc');
    expect(card.textContent).not.toContain('ngày 2');
  });

  it('code review: the divisor shown is the one used, even for a trip whose end is before its start', () => {
    const trip = seed({ startDate: '2026-08-10', endDate: '2026-08-08', expenses });
    vi.setSystemTime(new Date('2026-08-11T09:00:00+07:00'));
    render(<BudgetReport trip={trip} />);
    const card = screen.getByRole('region', { name: 'Tổng quan chi tiêu' });
    // Every date is outside such a range: nothing is variable spending, still no ÷0.
    expect(card.textContent).toContain('Phát sinh mỗi ngày0đ/ngày');
    expect(card.textContent).toContain('0đ ÷ 1 ngày');
  });

  it('code review: future-dated days never push today (open) behind "Xem thêm"', () => {
    const future = Array.from({ length: 6 }, (_, i) =>
      exp({ id: `f${i}`, amount: 100_000, date: `2026-08-1${i}` }),
    );
    // NOW is 09/08: six later days sit above it in the newest-first list.
    render(<BudgetReport trip={seed({ budget: 5_000_000, expenses: [...expenses, ...future] })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    const today = screen.getByRole('button', { name: /09\/08/ });
    expect(today.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: /Xem thêm 1 ngày/ })).toBeDefined();
  });

  it('code review: aria-controls only points at a panel that is in the DOM', () => {
    render(<BudgetReport trip={seed({ budget: 5_000_000, expenses })} />);
    const toggle = screen.getByRole('button', { name: 'Xem báo cáo' });
    expect(toggle.hasAttribute('aria-controls')).toBe(false);
    fireEvent.click(toggle);
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).not.toBeNull();
    const closed = screen.getByRole('button', { name: /08\/08/ });
    expect(closed.hasAttribute('aria-controls')).toBe(false);
    fireEvent.click(closed);
    expect(document.getElementById(closed.getAttribute('aria-controls')!)).not.toBeNull();
  });

  it('over budget shows "Đã vượt"; no budget shows a dash', () => {
    const over = seed({ budget: 1_000_000, expenses });
    const { unmount } = render(<BudgetReport trip={over} />);
    expect(screen.getByTestId('budget-left').textContent).toBe('Đã vượt 500.000đ');
    // F13: over budget also turns the hero red.
    expect(screen.getByTestId('spent-total').className).toContain('text-red-600');
    expect(screen.getByTestId('budget-left').className).toContain('text-red-700');
    unmount();
    render(<BudgetReport trip={seed({ expenses })} />);
    expect(screen.getByTestId('budget-left').textContent).toBe('—');
    expect(screen.getByText('Chưa đặt ngân sách')).toBeDefined();
  });

  it('#68: the bar carries no status colour; the status is an icon + text line and the 100% mark is on the bar', () => {
    const ok = seed({ budget: 5_000_000, expenses });
    const { unmount } = render(<BudgetReport trip={ok} />);
    expect(screen.getByTestId('budget-percent').textContent).toBe('30%');
    expect(screen.getByRole('progressbar').className).not.toMatch(/ring-/);
    expect(screen.queryByTestId('budget-status')).toBeNull();
    unmount();
    // 1.500.000 spent / 1.700.000 budget = 88%: near budget → text + icon, mark at 100%
    const warn = seed({ budget: 1_700_000, expenses });
    const warnRender = render(<BudgetReport trip={warn} />);
    expect(screen.getByTestId('budget-status').textContent).toBe('Sắp chạm ngân sách');
    warnRender.unmount();
    // 1.500.000 / 1.000.000 = 150%: over → text + icon; the 100% mark sits at 1/1.5 of the bar
    const over = seed({ budget: 1_000_000, expenses });
    render(<BudgetReport trip={over} />);
    expect(screen.getByTestId('budget-percent').textContent).toBe('150%');
    expect(screen.getByTestId('budget-percent').className).toContain('text-red-600');
    expect(screen.getByTestId('budget-status').textContent).toBe('Vượt ngân sách');
    expect(screen.getByTestId('budget-tick').style.left).toMatch(/^66\.6/);
  });

  it('list labels imported entries "từ file"; the inline add lives at the END of the list', () => {
    const onAdd = vi.fn();
    render(<ExpensesView trip={seed({ expenses })} onAdd={onAdd} onEdit={() => {}} />);
    // #69: days are folded outside the trip; open them to read the rows.
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    expect(screen.getAllByText('từ file')).toHaveLength(1);
    // Review round 5 supersedes UI-6's no-inline rule: the add is back but at the bottom
    // of the list (the itinerary's bottom-of-day pattern) — never next to the numbers.
    const add = screen.getByRole('button', { name: /Ghi chi tiêu/ });
    expect(add.dataset.addExpense).toBeDefined();
  });

  it('empty state keeps its own "Ghi chi tiêu" button', () => {
    const onAdd = vi.fn();
    render(<ExpensesView trip={seed()} onAdd={onAdd} onEdit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Ghi chi tiêu/ }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('a row without a note names its category once (title only, no repeated chip)', () => {
    const list = [
      exp({ id: 'plain', amount: 50_000, category: 'food' }),
      exp({ id: 'noted', amount: 70_000, category: 'food', note: 'Bún chả' }),
    ];
    render(<ExpensesView trip={seed({ expenses: list })} onAdd={() => {}} onEdit={() => {}} />);
    const rows = screen.getAllByTestId('expense-title').map((t) => t.closest('li')!);
    const plain = rows.find((r) => !r.textContent!.includes('Bún chả'))!;
    const noted = rows.find((r) => r.textContent!.includes('Bún chả'))!;
    // Plain row: the title is the only "Ăn uống" text; noted row: it lives in the meta line.
    expect(within(plain).getByTestId('expense-title').textContent).toBe('Ăn uống');
    expect(plain.textContent!.split('Ăn uống')).toHaveLength(2); // exactly once
    expect(within(noted).getByTestId('expense-title').textContent).toBe('Bún chả');
    expect(noted.textContent).toContain('Ăn uống ·');
    // UI-6: every row leads with a tinted category icon cell (decorative — aria-hidden).
    expect(plain.querySelector('[aria-hidden="true"] svg')).not.toBeNull();
  });

  it('F12: filters are wrapping chip groups with aria-pressed — same state, toggle-off, Xóa lọc', () => {
    render(<ExpensesView trip={seed({ expenses })} onAdd={() => {}} onEdit={() => {}} />);
    const filters = screen.getByTestId('expense-filters');
    // No <select> anymore; three labelled chip groups (Ngày group needs 2+ dates).
    expect(within(filters).queryByRole('combobox')).toBeNull();
    const catGroup = within(filters).getByRole('group', { name: 'Danh mục' });
    const payGroup = within(filters).getByRole('group', { name: 'Thanh toán' });
    expect(within(filters).getByRole('group', { name: 'Ngày' })).toBeDefined();
    expect(
      within(catGroup).getByRole('button', { name: 'Ăn uống' }).getAttribute('aria-pressed'),
    ).toBe('false');
    expect(within(payGroup).getByRole('button', { name: 'Thẻ' }).getAttribute('aria-pressed')).toBe(
      'false',
    );

    // Press a category chip → only matching rows stay; all three expenses listed before.
    fireEvent.click(screen.getByRole('button', { name: 'Mở tất cả' }));
    expect(screen.getAllByTestId('expense-title')).toHaveLength(3);
    fireEvent.click(within(catGroup).getByRole('button', { name: 'Lưu trú' }));
    expect(
      within(catGroup).getByRole('button', { name: 'Lưu trú' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getAllByTestId('expense-title')).toHaveLength(1);

    // Pressing the active chip again toggles it off.
    fireEvent.click(within(catGroup).getByRole('button', { name: 'Lưu trú' }));
    expect(screen.getAllByTestId('expense-title')).toHaveLength(3);

    // Payment + date filters combine; Xóa lọc resets everything in one tap.
    fireEvent.click(within(payGroup).getByRole('button', { name: 'Chuyển khoản' }));
    expect(screen.getAllByTestId('expense-title')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Xóa lọc' }));
    expect(screen.getAllByTestId('expense-title')).toHaveLength(3);
    expect(
      within(payGroup).getByRole('button', { name: 'Chuyển khoản' }).getAttribute('aria-pressed'),
    ).toBe('false');
  });

  // Class-presence guard only (jsdom has no layout): real wrapping is checked visually.
  it('F12: chip groups carry flex-wrap and no sideways-scroll class', () => {
    render(<ExpensesView trip={seed({ expenses })} onAdd={() => {}} onEdit={() => {}} />);
    for (const group of screen.getAllByRole('group')) {
      expect(group.className).toContain('flex-wrap');
      expect(group.className).not.toContain('overflow-x');
    }
  });

  it('F13: "Còn lại" is a medium line right under the hero, not a legend footnote', () => {
    seed({ budget: 5_000_000, expenses });
    render(<BudgetReport trip={stored()} />);
    const hero = screen.getByTestId('spent-total');
    const left = screen.getByTestId('budget-left');
    // Medium emphasis: bigger than caption copy, smaller than the hero; brand colour.
    expect(left.className).toContain('text-lg');
    expect(left.className).toContain('font-semibold');
    expect(left.className).toContain('text-brand-700');
    // Position: the line directly follows the hero row in reading order.
    expect(hero.compareDocumentPosition(left) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  describe('review UI-6', () => {
    const twoDays = [
      exp({ id: 'a', amount: 200_000, date: '2026-08-09' }),
      exp({ id: 'b', amount: 300_000, date: '2026-08-08' }),
    ];

    it('a permanent inline "Ghi chi tiêu" sits at the end of the list; empty state keeps its own', () => {
      const onAdd = vi.fn();
      const trip = seed({ expenses: twoDays });
      render(<ExpensesView trip={trip} onAdd={onAdd} onEdit={() => {}} />);
      // exactly one inline add — it never duplicates the empty-state CTA nor the dial
      const adds = screen.getAllByRole('button', { name: /Ghi chi tiêu/ });
      expect(adds).toHaveLength(1);
      fireEvent.click(adds[0]!);
      expect(onAdd).toHaveBeenCalled();
    });

    it('filter chips and "Xóa lọc" are 44 px touch targets', () => {
      render(
        <ExpensesView trip={seed({ expenses: twoDays })} onAdd={() => {}} onEdit={() => {}} />,
      );
      const chip = screen.getByRole('button', { name: 'Ăn uống' });
      expect(chip.className).toContain('min-h-11');
      expect(chip.className).not.toContain('min-h-9');
      fireEvent.click(chip);
      expect(screen.getByRole('button', { name: 'Xóa lọc' }).className).toContain('min-h-11');
    });

    it('an active date filter stays visible after its day loses every expense', () => {
      const trip = seed({ expenses: twoDays });
      const { rerender } = render(<ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />);
      const dateChip = () =>
        within(screen.getByRole('group', { name: 'Ngày' })).getByRole('button', { name: /09\/08/ });
      fireEvent.click(dateChip());
      const fewer = { ...trip, expenses: [twoDays[1]!] }; // only 08/08 left
      rerender(<ExpensesView trip={fewer} onAdd={() => {}} onEdit={() => {}} />);
      const chip = dateChip();
      expect(chip.getAttribute('aria-pressed')).toBe('true'); // the reason is on screen…
      fireEvent.click(chip); // …and can be tapped off
      expect(screen.queryByText(/Không có khoản chi nào khớp bộ lọc/)).toBeNull();
    });

    it('filter group ids are unique per instance (useId)', () => {
      const trip = seed({ expenses: twoDays });
      render(
        <>
          <ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />
          <ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />
        </>,
      );
      const groups = screen.getAllByRole('group', { name: 'Danh mục' });
      expect(groups).toHaveLength(2);
      const ids = groups.map((g) => g.getAttribute('aria-labelledby'));
      expect(ids[0]).not.toBe(ids[1]);
      for (const g of groups)
        expect(g.contains(document.getElementById(g.getAttribute('aria-labelledby')!))).toBe(true);
    });
  });

  it('quick form: amount focused, icon categories, save → toast with Hoàn tác', () => {
    localStorage.setItem('travel-planner:last-payment-method', 'transfer');
    const trip = seed();
    const onClose = vi.fn();
    render(<ExpenseForm trip={trip} prefill={{}} onClose={onClose} />);
    const amount = screen.getByLabelText('Số tiền');
    expect(document.activeElement).toBe(amount);
    expect(amount.getAttribute('inputmode')).toBe('decimal');
    // Payment method remembered from last time.
    expect(screen.getByRole('button', { name: 'Chuyển khoản' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.change(amount, { target: { value: '50k' } });
    const transport = screen.getByRole('button', { name: 'Di chuyển' });
    expect(transport.querySelector('svg')).not.toBeNull();
    fireEvent.click(transport);
    fireEvent.click(screen.getByRole('button', { name: 'Ghi lại' }));

    expect(onClose).toHaveBeenCalled();
    expect(stored().expenses).toHaveLength(1);
    expect(stored().expenses[0]).toMatchObject({
      amount: 50_000,
      category: 'transport',
      paymentMethod: 'transfer',
      date: '2026-08-09',
    });
    expect(stored().expenses[0]!.source).toBeUndefined();
    const toast = useToast.getState().toast!;
    expect(toast.message).toBe('Đã ghi 50.000đ');
    act(() => {
      toast.undo!();
    });
    expect(stored().expenses).toHaveLength(0);
  });

  it('Enter in the amount field saves; editing shows no undo toast', () => {
    const trip = seed({ expenses: [exp({ id: 'x', amount: 10_000 })] });
    render(<ExpenseForm trip={trip} prefill={{ edit: trip.expenses[0] }} onClose={() => {}} />);
    const amount = screen.getByLabelText('Số tiền');
    fireEvent.change(amount, { target: { value: '15k' } });
    fireEvent.keyDown(amount, { key: 'Enter' });
    expect(stored().expenses[0]!.amount).toBe(15_000);
    expect(useToast.getState().toast).toBeNull();
  });
});

describe('Đặt chỗ tab', () => {
  const bk = (over: Partial<Booking> & { id: string; start: string }): Booking => ({
    type: 'flight',
    title: over.id,
    ...over,
  });
  const bookings = [
    bk({ id: 'Bay ra', start: '2026-08-08T06:00', end: '2026-08-08T07:15', code: 'OLD111' }),
    bk({ id: 'Bay về', start: '2026-08-10T18:30', end: '2026-08-10T19:45', code: 'ABC123' }),
    bk({
      id: 'Khách sạn biển',
      type: 'hotel',
      start: '2026-08-08T14:00',
      end: '2026-08-10T12:00',
    }),
  ];

  it('splitBookings: by Vietnam time; a stay in progress is still upcoming', () => {
    expect(nowInVietnamLocal(NOW)).toBe('2026-08-09T07:35');
    const { upcoming, past } = splitBookings(bookings, '2026-08-09T07:35');
    expect(upcoming.map((b) => b.id)).toEqual(['Khách sạn biển', 'Bay về']);
    expect(past.map((b) => b.id)).toEqual(['Bay ra']);
    // A date-only booking lasts the whole day.
    const dateOnly = bk({ id: 'Vé', start: '2026-08-09' });
    expect(splitBookings([dateOnly], '2026-08-09T22:00').upcoming).toHaveLength(1);
  });

  it('ticket stubs: groups, big times, hotel line, copy with feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<BookingsView trip={seed({ bookings })} />);

    expect(screen.getByRole('heading', { name: 'Sắp tới (2)' })).toBeDefined();
    const pastToggle = screen.getByRole('button', { name: /Đã qua \(1\)/ });
    expect(pastToggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('OLD111')).toBeNull();

    const flight = screen.getByRole('article', { name: 'Bay về' });
    expect(within(flight).getByText('18:30').className).toContain('text-2xl');
    expect(within(flight).getByText('19:45')).toBeDefined();
    expect(within(flight).getByText('ABC123').className).toContain('font-mono');

    const hotel = screen.getByRole('article', { name: 'Khách sạn biển' });
    expect(within(hotel).getByTestId('stay-times').textContent).toBe(
      'Nhận phòng 14:00 · Trả 12:00',
    );
    expect(within(hotel).getByText(/2 đêm/)).toBeDefined();

    const copy = within(flight).getByRole('button', { name: 'Chép mã ABC123' });
    expect(copy.className).toContain('min-h-11');
    // The live region is already there (empty) before copying, so the change is announced.
    expect(within(flight).getByRole('status').textContent).toBe('');
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(writeText).toHaveBeenCalledWith('ABC123');
    expect(copy.textContent).toBe('Đã chép');
    expect(within(flight).getByRole('status').textContent).toBe('Đã chép mã ABC123');

    fireEvent.click(pastToggle);
    expect(screen.getByText('OLD111')).toBeDefined();
  });

  it('copy failure tells the user how to copy by hand', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    render(<BookingsView trip={seed({ bookings: [bookings[1]!] })} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Chép mã ABC123' }));
    });
    expect(screen.getByRole('status').textContent).toMatch(/Không chép được/);
  });
});

describe('Chuẩn bị tab', () => {
  const item = (id: string, text: string, checked: boolean, group?: string): ChecklistItem => ({
    id,
    text,
    checked,
    group,
  });

  it('sticky progress, packed items last and dimmed, docked add bar keeps focus', () => {
    seed({
      checklist: [
        item('1', 'Kem chống nắng', true, 'Đồ dùng'),
        item('2', 'Sạc dự phòng', false, 'Đồ dùng'),
        item('3', 'Áo khoác', false, 'Quần áo'),
      ],
    });
    render(<LiveChecklist />);
    const progress = screen.getByTestId('checklist-progress');
    expect(progress.className).toContain('sticky');
    expect(progress.textContent).toContain('1/3');
    expect(progress.style.zIndex).toBe(String(Z.stickyBar));

    const ticks = screen.getAllByRole('button', { name: /^(Bỏ )?[Tt]ick / });
    // Within "Đồ dùng": the unpacked item comes first, the packed one after it.
    expect(ticks.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Tick Sạc dự phòng',
      'Bỏ tick Kem chống nắng',
      'Tick Áo khoác',
    ]);
    // Packed = tinted row + struck-through text, not a faded row (GĐ 8 UI-1: opacity-60 on
    // grey text dropped below 4.5:1).
    const packed = ticks[1]!.closest('[data-checked]')!;
    expect(packed.className).toContain('bg-slate-50');
    expect(packed.className).not.toContain('opacity-');
    expect(packed.querySelector('.line-through')).not.toBeNull();
    expect(ticks[0]!.className).toContain('h-11'); // 44 px target

    const bar = screen.getByTestId('checklist-add-bar');
    expect(bar.className).toContain('fixed');
    expect(bar.className).toContain('bottom-[calc(3.8125rem+env(safe-area-inset-bottom))]');
    expect(bar.style.zIndex).toBe(String(Z.dockedBar));
    expect(Z.dockedBar).toBeLessThan(Z.conflictBanner); // banners stay tappable

    const input = screen.getByLabelText('Món cần mang');
    input.focus();
    fireEvent.change(input, { target: { value: 'Bàn chải' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'Dép' } });
    fireEvent.click(screen.getByRole('button', { name: 'Thêm món' }));
    expect(stored().checklist.map((c) => c.text)).toEqual([
      'Kem chống nắng',
      'Sạc dự phòng',
      'Áo khoác',
      'Bàn chải',
      'Dép',
    ]);
    expect(document.activeElement).toBe(input);
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('applying a template says "Thêm N món, M món đã có" and can be undone', () => {
    seed({ checklist: [item('1', 'Kem chống nắng', false)] });
    useTemplates.setState({
      templates: [
        {
          id: 't1',
          name: 'Đi biển',
          items: [{ text: 'kem chống nắng' }, { text: 'Kính bơi' }, { text: 'Mũ' }],
        },
      ],
      fromCache: false,
    });
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: /Mẫu/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Đi biển/ }));
    expect(screen.getByRole('status').textContent).toBe('Thêm 2 món, 1 món đã có (mẫu “Đi biển”).');
    expect(stored().checklist).toHaveLength(3);
    const toast = useToast.getState().toast!;
    expect(toast.message).toBe('Thêm 2 món, 1 món đã có');
    act(() => {
      toast.undo!();
    });
    expect(stored().checklist.map((c) => c.text)).toEqual(['Kem chống nắng']);
  });
});

describe('review UI-6 round 4: Xem on a filtered-out expense', () => {
  const expenses = [
    exp({ id: 'e-food', amount: 50_000, category: 'food', note: 'Bún chả' }),
    exp({ id: 'e-move', amount: 80_000, category: 'transport', note: 'Taxi' }),
  ];
  const row = (id: string) => document.querySelector(`[data-reveal-id="${id}"]`);
  const foodChip = () => screen.getByRole('button', { name: 'Ăn uống' });
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 0)));

  it('lifts the filters once so the row renders; a re-applied filter is left alone', async () => {
    const trip = seed({ expenses });
    const view = (reveal: { tab: string; id: string; auto?: boolean } | null) => (
      <ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} reveal={reveal} />
    );
    const { rerender } = render(view(null));
    fireEvent.click(foodChip());
    expect(row('e-move')).toBeNull();

    // auto reveals never touch the user's filters
    rerender(view({ tab: 'expenses', id: 'e-move', auto: true }));
    await tick();
    expect(foodChip().getAttribute('aria-pressed')).toBe('true');

    const xem = { tab: 'expenses', id: 'e-move' };
    rerender(view(xem));
    await tick();
    expect(row('e-move')).not.toBeNull();
    expect(foodChip().getAttribute('aria-pressed')).toBe('false');

    // the same reveal is one-shot: filtering again afterwards sticks
    fireEvent.click(foodChip());
    await tick();
    expect(foodChip().getAttribute('aria-pressed')).toBe('true');
    expect(row('e-move')).toBeNull();
  });
});

describe('review UI-6 round 5: Xem on a booking inside the collapsed "Đã qua"', () => {
  const bookings: Booking[] = [
    { id: 'b-next', type: 'hotel', title: 'Khách sạn', start: '2099-01-01T14:00' },
    { id: 'b-old', type: 'bus', title: 'Xe khách', start: '2000-01-01T08:00' },
  ];
  const card = (id: string) => document.querySelector(`[data-reveal-id="${id}"]`);
  const tick = () => act(async () => await new Promise((r) => setTimeout(r, 0)));

  it('opens the past section once so the card renders; auto reveals leave it shut', async () => {
    const trip = seed({ bookings });
    const view = (reveal: { tab: string; id: string; auto?: boolean } | null) => (
      <BookingsView trip={trip} reveal={reveal} />
    );
    const { rerender } = render(view(null));
    expect(card('b-old')).toBeNull(); // collapsed: there are upcoming bookings

    rerender(view({ tab: 'bookings', id: 'b-old', auto: true }));
    await tick();
    expect(card('b-old')).toBeNull();

    rerender(view({ tab: 'bookings', id: 'b-old' }));
    await tick();
    expect(card('b-old')).not.toBeNull();

    // collapsing it again afterwards sticks (the reveal is one-shot)
    fireEvent.click(screen.getByRole('button', { name: /Đã qua/ }));
    await tick();
    expect(card('b-old')).toBeNull();
  });
});

describe('review UI-6 round 8: docked bar when the list fills during the confirm', () => {
  it('"Thêm nữa" with no room left keeps the typed text and says why', async () => {
    seed({ checklist: [{ id: 'k1', text: 'Kính râm', checked: false }] });
    useToast.setState({ toast: null });
    render(<LiveChecklist />);
    const bar = screen.getByTestId('checklist-add-bar');
    const field = within(bar).getByLabelText('Món cần mang') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'Kính râm' } });
    fireEvent.click(within(bar).getByRole('button', { name: 'Thêm món' }));
    const confirm = await screen.findByRole('dialog', { name: 'Đã có món trùng tên' });
    // another device fills the list while the confirm is open
    act(() => {
      // braces: a persisted store's setState returns a promise — act() must not get it,
      // or the act scope never closes and later renders in this file never commit
      void useTrips.setState((st) => ({
        trips: st.trips.map((t) => ({
          ...t,
          checklist: Array.from({ length: LIMITS.checklist }, (_, k) => ({
            id: `c${k}`,
            text: `Món ${k}`,
            checked: false,
          })),
        })),
      }));
    });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Thêm nữa' }));
    expect(field.value).toBe('Kính râm');
    expect(useToast.getState().toast?.message).toContain('Đã đủ số món tối đa');
  });
});

describe('checklist item notes', () => {
  const withNote = () =>
    seed({
      checklist: [
        { id: 'c1', text: 'Ô dù', note: 'loại gấp gọn', checked: false },
        { id: 'c2', text: 'Kem chống nắng', checked: false },
      ],
    });

  it('a saved note rides small under the item name', () => {
    withNote();
    render(<LiveChecklist />);
    const note = screen.getByText('loại gấp gọn');
    expect(note.className).toContain('text-xs');
    // same row shell as the item it annotates
    expect(note.closest('[data-reveal-id]')).toBe(
      screen.getByText('Ô dù').closest('[data-reveal-id]'),
    );
  });

  it('pen button opens the inline editor prefilled; Enter saves to the store', () => {
    const trip = withNote();
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú Ô dù' }));
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    expect((input as HTMLInputElement).value).toBe('loại gấp gọn');
    fireEvent.change(input, { target: { value: 'loại che mưa to' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(stored().checklist.find((c) => c.id === 'c1')!.note).toBe('loại che mưa to');
    expect(trip.checklist).toHaveLength(2); // untouched otherwise
    // editor closed after saving
    expect(screen.queryByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' })).toBeNull();
  });

  it('items without a note offer "Ghi chú cho …"; blur saves what was typed', () => {
    withNote();
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: 'Ghi chú cho Kem chống nắng' }));
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Kem chống nắng' });
    fireEvent.change(input, { target: { value: 'loại 50+ cho bé' } });
    fireEvent.blur(input);
    expect(stored().checklist.find((c) => c.id === 'c2')!.note).toBe('loại 50+ cho bé');
  });

  it('Escape closes the editor without saving', () => {
    withNote();
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú Ô dù' }));
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    fireEvent.change(input, { target: { value: 'đổi rồi hối' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(stored().checklist.find((c) => c.id === 'c1')!.note).toBe('loại gấp gọn');
    expect(screen.queryByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' })).toBeNull();
  });

  it('saving an empty note removes it', () => {
    withNote();
    render(<LiveChecklist />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú Ô dù' }));
    const input = screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' });
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(stored().checklist.find((c) => c.id === 'c1')!.note).toBeUndefined();
  });

  it('unchanged notes do not touch the trip (no phantom version bump)', () => {
    withNote();
    render(<LiveChecklist />);
    const v0 = stored().version;
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ghi chú Ô dù' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Nội dung ghi chú cho Ô dù' }), {
      key: 'Enter',
    });
    expect(stored().version).toBe(v0);
  });

  it('templates carry notes round-trip: save from list, apply into a fresh trip', () => {
    const trip = withNote();
    const payload = checklistToTemplateItems(trip);
    expect(payload).toContainEqual({ text: 'Ô dù', note: 'loại gấp gọn' });
    const fresh = seed({ checklist: [] });
    const merged = applyChecklistTemplate(fresh, payload);
    expect(merged.checklist.find((c) => c.text === 'Ô dù')!.note).toBe('loại gấp gọn');
    expect(merged.checklist.find((c) => c.text === 'Kem chống nắng')!.note).toBeUndefined();
  });
});

describe('booking one-tap expense logging', () => {
  const busBooking = {
    id: 'bk1',
    type: 'bus' as const,
    title: 'Phương Trang Chiều Đi',
    start: '2026-08-09T06:30',
    cost: 640_000,
  };

  it('creates a linked expense mapped from the booking type and date', () => {
    const trip = seed({});
    const next = logBookingExpenseOnce(trip, busBooking);
    expect(next.expenses).toHaveLength(1);
    const e = next.expenses[0]!;
    expect(e.amount).toBe(640_000);
    expect(e.category).toBe('transport');
    expect(e.date).toBe('2026-08-09');
    expect(e.bookingId).toBe('bk1');
    expect(e.note).toBe('Phương Trang Chiều Đi');
  });

  it('never duplicates: a second call with the same booking is a no-op', () => {
    const trip = seed({});
    const once = logBookingExpenseOnce(trip, busBooking);
    const twice = logBookingExpenseOnce(once, busBooking);
    expect(twice.expenses).toHaveLength(1);
  });

  it('hotel maps to stay; costless bookings create nothing', () => {
    const trip = seed({});
    const hotel = logBookingExpenseOnce(trip, { ...busBooking, type: 'hotel' as const });
    expect(hotel.expenses[0]!.category).toBe('stay');
    const free = logBookingExpenseOnce(trip, { ...busBooking, id: 'bk2', cost: undefined });
    expect(free.expenses).toHaveLength(0);
  });
});

describe('budget editing in the expenses tab', () => {
  it('pen opens the dialog prefilled; saving updates the trip budget', () => {
    seed({ budget: 8_000_000 });
    render(<BudgetReport trip={useTrips.getState().trips[0]!} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ngân sách' }));
    const input = screen.getByLabelText(/Tổng ngân sách/) as HTMLInputElement;
    expect(input.value).toBe('8000000');
    fireEvent.change(input, { target: { value: '10.000.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    expect(stored().budget).toBe(10_000_000);
  });

  it('empty input removes the budget; invalid input cannot be saved', () => {
    seed({ budget: 8_000_000 });
    const live = () => <BudgetReport trip={useTrips.getState().trips[0]!} />;
    const { rerender } = render(live());
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ngân sách' }));
    const input = screen.getByLabelText(/Tổng ngân sách/);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    expect(stored().budget).toBeUndefined();
    // invalid: reopen, type garbage — the save button is disabled and budget untouched
    rerender(live());
    fireEvent.click(screen.getByRole('button', { name: 'Đặt ngân sách' }));
    fireEvent.change(screen.getByLabelText(/Tổng ngân sách/), { target: { value: '-5' } });
    expect(
      (screen.getByRole('button', { name: 'Lưu ngân sách' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('editing the budget keeps days and activities intact', () => {
    const trip = seed({ budget: 5_000_000 });
    const dayCount = trip.days.length;
    render(<BudgetReport trip={useTrips.getState().trips[0]!} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sửa ngân sách' }));
    fireEvent.change(screen.getByLabelText(/Tổng ngân sách/), { target: { value: '6000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ngân sách' }));
    expect(stored().days).toHaveLength(dayCount);
    expect(stored().name).toBe(trip.name);
  });
});
