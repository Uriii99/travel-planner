// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Expense, Trip } from '../../types/trip';
import { BudgetReport } from './BudgetReport';

const exp = (patch: Partial<Expense>): Expense => ({
  id: 'x',
  date: '2026-12-21',
  amount: 100_000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-12-01T00:00:00.000Z',
  ...patch,
});

function trip(patch: Partial<Trip>, days = 4): Trip {
  const t = {
    ...createTrip({
      name: 'Đà Lạt',
      startDate: '2026-12-20',
      endDate: `2026-12-${String(19 + days).padStart(2, '0')}`,
    }),
    ...patch,
  };
  useTrips.setState({ trips: [t], hydrated: true });
  return t;
}

const info = () => screen.getByRole('button', { name: 'Giải thích tổng quan chi tiêu' });
const box = () => document.getElementById(info().getAttribute('aria-controls') ?? '');

function setToday(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${iso}T09:00:00+07:00`) });
}

beforeEach(() => {
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('#overview info (i): closed by default, inline box, state-specific text', () => {
  it('is closed by default and the box is not in the DOM', () => {
    setToday('2026-12-22');
    render(
      <BudgetReport trip={trip({ budget: 1_000_000, expenses: [exp({ date: '2026-12-20' })] })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    expect(info().getAttribute('aria-expanded')).toBe('false');
    expect(box()).toBeNull();
  });

  it('opens an inline box under the title and pushes the pills down; no plain-text symbols', () => {
    setToday('2026-12-22');
    render(
      <BudgetReport trip={trip({ budget: 1_000_000, expenses: [exp({ date: '2026-12-21' })] })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    expect(info().getAttribute('aria-expanded')).toBe('true');
    expect(box()?.textContent).toContain('Từ nay mỗi ngày được tiêu');
    expect(box()?.textContent).not.toMatch(/[÷−=]/);
  });

  it('during the trip: average excludes today and later days; budget left is split over days left incl. today', () => {
    setToday('2026-12-22');
    render(
      <BudgetReport trip={trip({ budget: 1_000_000, expenses: [exp({ date: '2026-12-20' })] })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    const text = box()!.textContent!;
    expect(text).toContain('chỉ tính các ngày đã qua');
    expect(text).toContain('không gồm hôm nay');
    expect(text).toContain('tính cả hôm nay');
    expect(text).not.toContain('nhiều đêm');
  });

  it('during with a multi-day spread entry: adds the one-line note about allocated stays and car rentals', () => {
    setToday('2026-12-22');
    render(
      <BudgetReport
        trip={trip({
          budget: 1_000_000,
          expenses: [exp({ date: '2026-12-20', amount: 300_000, category: 'stay', spreadDays: 3 })],
        })}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    expect(box()!.textContent).toContain(
      'Tiền phòng nhiều đêm và thuê xe được tính theo phần phân bổ của từng ngày.',
    );
  });

  it('before the trip: daily budget is described in words, average says when it starts', () => {
    setToday('2026-12-08');
    render(
      <BudgetReport trip={trip({ budget: 1_000_000, expenses: [exp({ date: '2026-12-20' })] })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    const text = box()!.textContent!;
    expect(text).toContain('chia đều tổng ngân sách cho toàn bộ số ngày của chuyến');
    expect(text).toContain('sẽ bắt đầu hiện sau khi hết ngày đầu tiên');
  });

  it('before the trip without a budget: the daily-budget line is left out', () => {
    setToday('2026-12-08');
    render(<BudgetReport trip={trip({ expenses: [exp({ date: '2026-12-20' })] })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    expect(box()!.textContent).not.toContain('Ngân sách mỗi ngày');
  });

  it('a one-day trip before it starts says the average appears when the trip ends', () => {
    setToday('2026-12-08');
    render(
      <BudgetReport trip={trip({ budget: 500_000, expenses: [exp({ date: '2026-12-20' })] }, 1)} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    expect(box()!.textContent).toContain('sẽ hiện khi chuyến đi kết thúc');
    expect(screen.getByText('Sẽ hiện khi chuyến đi kết thúc')).toBeDefined();
  });

  it('after the trip: average covers every expense, including the pre-trip deposit and post-trip entries', () => {
    setToday('2027-01-05');
    render(
      <BudgetReport
        trip={trip({
          budget: 1_000_000,
          expenses: [exp({ date: '2026-12-10' }), exp({ date: '2026-12-25' })],
        })}
      />,
    );
    // after the trip the report is open by default
    fireEvent.click(info());
    expect(box()!.textContent).toContain('cọc trước chuyến và khoản ghi sau ngày về');
  });

  it('closing and reopening the report resets the box to closed', () => {
    setToday('2026-12-22');
    render(
      <BudgetReport trip={trip({ budget: 1_000_000, expenses: [exp({ date: '2026-12-20' })] })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    fireEvent.click(info());
    expect(box()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn báo cáo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }));
    expect(info().getAttribute('aria-expanded')).toBe('false');
    expect(box()).toBeNull();
  });
});
