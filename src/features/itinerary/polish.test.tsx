// @vitest-environment jsdom
/**
 * Polish GĐ 6 (v0.6.5): trip page, itinerary cards and Hôm nay fixes — issues #10, #19,
 * #20, #4 and backlog items. All data invented.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, todayInVietnam } from '../../lib/dates';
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
