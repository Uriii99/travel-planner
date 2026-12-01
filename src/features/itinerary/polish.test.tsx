// @vitest-environment jsdom
/**
 * Polish GĐ 6 (v0.6.5): trip page, itinerary cards and Hôm nay fixes — issues #10, #19,
 * #20, #4 and backlog items. All data invented.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayInVietnam } from '../../lib/dates';
import { moveTargets } from '../../lib/todayLogic';
import { useAuth } from '../../store/auth';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Trip } from '../../types/trip';
import { TripPage } from './TripPage';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
});
afterEach(cleanup);

function seed(offsetDays: number): Trip {
  const t = todayInVietnam();
  const trip = createTrip({
    name: 'Quy Nhơn',
    startDate: addDays(t, offsetDays),
    endDate: addDays(t, offsetDays + 2),
  });
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}

const nav = () => within(screen.getByRole('navigation', { name: 'Chế độ xem chuyến đi' }));
const tabs = () =>
  within(screen.getByRole('navigation', { name: 'Chế độ xem chuyến đi' }))
    .getAllByRole('button')
    .map((b) => b.textContent);

describe('"Chuyển sang ngày…" numbering (#19)', () => {
  // The issue's case: 4-day trip 29/11–02/12, today is day 2 (30/11).
  const days = [
    { id: 'd1', date: '2026-11-29' },
    { id: 'd2', date: '2026-11-30' },
    { id: 'd3', date: '2026-12-01' },
    { id: 'd4', date: '2026-12-02' },
  ];

  it('past and current days are left out but the rest keep their real "Ngày N"', () => {
    expect(moveTargets(days, 'd2', '2026-11-30')).toEqual([
      { id: 'd3', date: '2026-12-01', number: 3 },
      { id: 'd4', date: '2026-12-02', number: 4 },
    ]);
  });

  it('the dropdown on Hôm nay shows "Ngày 3" / "Ngày 4", not "Ngày 1" / "Ngày 2"', () => {
    const trip = seed(-1); // today = day 2 of a 3-day trip
    trip.days[1]!.activities.push({
      id: 'a',
      title: 'Eo Gió',
      category: 'sight',
      status: 'skipped',
    });
    useTrips.setState({ trips: [trip] });
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getByRole('button', { name: /Đã xong/ })); // skipped items fold here
    fireEvent.click(screen.getByRole('button', { name: /Dời/ }));
    const options = within(screen.getByRole('combobox', { name: 'Chọn ngày đích' })).getAllByRole(
      'option',
    );
    expect(options.slice(1).map((o) => o.textContent)).toEqual([
      expect.stringMatching(/^Ngày 3 · /),
    ]);
  });
});

describe('trip tabs (#10)', () => {
  it('Lịch trình comes first; an upcoming trip opens on it', () => {
    const trip = seed(5);
    render(<TripPage id={trip.id} />);
    expect(tabs()).toEqual(['Lịch trình', 'Hôm nay', 'Đặt chỗ', 'Chi tiêu', 'Hành lý']);
    expect(nav().getByRole('button', { name: 'Lịch trình' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });

  it('an ongoing trip still opens on Hôm nay — only the order changed', () => {
    const trip = seed(-1);
    render(<TripPage id={trip.id} />);
    expect(tabs()[0]).toBe('Lịch trình');
    expect(nav().getByRole('button', { name: 'Hôm nay' }).getAttribute('aria-current')).toBe(
      'true',
    );
  });
});
