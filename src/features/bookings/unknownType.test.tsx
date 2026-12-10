// @vitest-environment jsdom
/**
 * A booking type this build does not know (written by a newer app version — the PWA only
 * updates when the user accepts) must show as "Khác", never crash on a missing icon.
 * All data invented.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Booking, Trip } from '../../types/trip';
import { BookingEventCard } from './BookingEventCard';
import { BookingsView } from './BookingsView';
import { logBookingExpenseOnce } from './bookingExpense';
import { eventIconKey } from './bookingIcons';
import { bookingEventLabel, bookingEventsOn } from './bookingTimeline';
import { knownType } from './bookingTypes';

beforeEach(() => {
  stubMatchMedia(false);
  stubDialog();
  useTrips.setState({ trips: [], hydrated: true });
});
afterEach(cleanup);

const future = {
  id: 'bk-new',
  type: 'scooter',
  title: 'Xe máy Phương Nam',
  start: '2099-01-02T08:00',
  end: '2099-01-04T18:00',
  cost: 390_000,
} as unknown as Booking;

const tripWith = (b: Booking): Trip => ({
  ...createTrip({ name: 'Đà Lạt', startDate: '2099-01-01', endDate: '2099-01-05' }),
  bookings: [b],
});

describe('unknown booking type', () => {
  it('knownType keeps known types and maps the rest to "other"', () => {
    expect(knownType('hotel')).toBe('hotel');
    expect(knownType('scooter')).toBe('other');
  });

  it('timeline row: "Đặt chỗ" label and the ticket icon key', () => {
    const [ev] = bookingEventsOn([future], '2099-01-02');
    expect(bookingEventLabel(ev!)).toBe('Đặt chỗ');
    expect(eventIconKey(ev!)).toBe('other');
  });

  it('the bookings tab and a timeline card render it as "Khác"', () => {
    const t = tripWith(future);
    useTrips.setState({ trips: [t], hydrated: true });
    render(<BookingsView trip={t} />);
    expect(screen.getByRole('article', { name: future.title }).textContent).toContain('Khác');
    cleanup();
    const [ev] = bookingEventsOn([future], '2099-01-02');
    render(<BookingEventCard event={ev!} onOpen={() => {}} />);
    expect(screen.getByText(future.title)).toBeDefined();
  });

  it('"Ghi chi" files it under "Khác"', () => {
    const next = logBookingExpenseOnce(tripWith(future), future);
    expect(next.expenses[0]?.category).toBe('other');
  });
});
