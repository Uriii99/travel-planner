// @vitest-environment jsdom
/**
 * #73: a day with bookings but no activities must not show the big "Chưa có hoạt động"
 * box (it sat flush under the booking cards); it gets a compact row instead. A truly
 * empty day keeps the big box.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, todayInVietnam } from '../../lib/dates';
import { useAuth } from '../../store/auth';
import { addBooking, createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import { TripPage } from './TripPage';

vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

const BIG = 'Chưa có hoạt động nào trong ngày này';
const SHORT = 'Chưa có hoạt động trong ngày này.';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
});
afterEach(cleanup);

// A future trip opens on the plan tab (a trip running today opens on Hôm nay).
function seed(withBooking: boolean) {
  const today = todayInVietnam();
  const start = addDays(today, 1);
  let trip = createTrip({ name: 'Phan Thiết', startDate: start, endDate: start });
  if (withBooking)
    trip = addBooking(trip, {
      type: 'bus',
      title: 'Xe khách Phương Trang',
      start: `${start}T06:30`,
    });
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}

describe('#73 · empty-day box vs. booking-only day', () => {
  it('a day with only a booking shows the compact row, not the big box', () => {
    const trip = seed(true);
    render(<TripPage id={trip.id} />);
    expect(screen.getByText(SHORT)).toBeDefined();
    expect(screen.queryByText(BIG)).toBeNull();
  });

  it('the compact row keeps "Thêm hoạt động" (with its hook) and "Nhập vào ngày này"', () => {
    const trip = seed(true);
    render(<TripPage id={trip.id} />);
    const add = screen.getByRole('button', { name: 'Thêm hoạt động' });
    expect(add.hasAttribute('data-add-activity')).toBe(true);
    fireEvent.click(add);
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('#77: the two buttons wrap as ONE group, never split across lines', () => {
    const trip = seed(true);
    render(<TripPage id={trip.id} />);
    const add = screen.getByRole('button', { name: 'Thêm hoạt động' });
    const imp = screen.getByRole('button', { name: 'Nhập vào ngày này' });
    const group = add.parentElement!;
    expect(imp.parentElement).toBe(group);
    // The group is its own flex item next to the text, not the dashed row itself.
    expect(group.querySelector('p')).toBeNull();
    // Phone: one row of two equal halves; from `sm` up: a wrapping flex group as before.
    expect(group.className.split(' ')).toEqual(
      expect.arrayContaining(['grid', 'grid-cols-2', 'sm:flex', 'sm:flex-wrap']),
    );
  });

  it('a truly empty day keeps the big box and its two actions', () => {
    const trip = seed(false);
    render(<TripPage id={trip.id} />);
    expect(screen.getByText(BIG)).toBeDefined();
    expect(screen.queryByText(SHORT)).toBeNull();
  });
});
