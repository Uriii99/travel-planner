// @vitest-environment jsdom
/**
 * Issue #61: dates outside the trip range. Soft amber warning while typing (never blocking),
 * a persistent "Ngoài kế hoạch" mark on the booking card and the expense day group, and a
 * collapsed "Ngoài kế hoạch (N)" section at the end of the itinerary so such bookings no
 * longer vanish. In-range data must look exactly as before.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OutsideRangeNote } from '../../components/OutsideRangeNote';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia } from '../../test/jsdom';
import type { Booking, Expense, Trip } from '../../types/trip';
import { BookingForm } from '../bookings/BookingForm';
import { BookingsView } from '../bookings/BookingsView';
import { ExpenseForm } from '../expenses/ExpenseForm';
import { ExpensesView } from '../expenses/ExpensesView';
import { OutsidePlanSection } from './OutsidePlanSection';
import { bookingDates, bookingOutsideTrip, isOutsideTrip } from '../../lib/tripRange';

const NOTE = /Ngoài khoảng kế hoạch/;
const CHIP = 'Ngoài kế hoạch';

const booking = (over: Partial<Booking> & { id: string; title: string }): Booking => ({
  type: 'bus',
  start: '2026-12-07T08:00',
  ...over,
});

function seed(patch: Partial<Trip> = {}): Trip {
  const trip = {
    ...createTrip({ name: 'Đà Lạt', startDate: '2026-12-07', endDate: '2026-12-11' }),
    ...patch,
  };
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}

beforeEach(() => {
  // Fixed "today" before the trip: "Sắp tới" vs "Đã qua" must not depend on the real clock.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-06T10:00:00+07:00'));
  stubDialog();
  stubMatchMedia(false);
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  useTrips.setState({ trips: [], hydrated: true });
});

describe('range helpers', () => {
  const trip = { startDate: '2026-12-07', endDate: '2026-12-11' };

  it('both ends of the trip are inside; the day before and after are outside', () => {
    expect(isOutsideTrip(trip, '2026-12-07')).toBe(false);
    expect(isOutsideTrip(trip, '2026-12-11')).toBe(false);
    expect(isOutsideTrip(trip, '2026-12-06')).toBe(true);
    expect(isOutsideTrip(trip, '2026-12-12')).toBe(true);
  });

  it('a booking is outside when ANY of its dates is outside (hotel checkout too)', () => {
    const hotel = booking({
      id: 'h',
      title: 'Khách sạn',
      type: 'hotel',
      start: '2026-12-10T14:00',
      end: '2026-12-13T12:00',
    });
    expect(bookingDates(hotel)).toEqual(['2026-12-10', '2026-12-13']);
    expect(bookingOutsideTrip(trip, hotel)).toBe(true);
    expect(bookingOutsideTrip(trip, booking({ id: 'b', title: 'Xe' }))).toBe(false);
  });

  it('an overnight ride landing after the trip is NOT outside: it shows on its departure day (PR #60 review)', () => {
    const flight = booking({
      id: 'f',
      title: 'Bay đêm',
      type: 'flight',
      start: '2026-12-11T23:00',
      end: '2026-12-12T01:00',
    });
    expect(bookingDates(flight)).toEqual(['2026-12-11']);
    expect(bookingOutsideTrip(trip, flight)).toBe(false);
    // …but a departure outside the trip still is
    expect(bookingOutsideTrip(trip, { ...flight, start: '2026-12-12T08:00' })).toBe(true);
  });
});

describe('soft warning while entering a date', () => {
  it('booking: a departure outside the range shows the note; saving is still allowed', () => {
    const trip = seed();
    const onSave = vi.fn();
    render(
      <BookingForm
        trip={trip}
        initial={booking({ id: 'b', title: 'Xe về', start: '2026-12-15T08:00' })}
        onSave={onSave}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(NOTE)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('booking: an in-range date shows no note', () => {
    const trip = seed();
    render(
      <BookingForm
        trip={trip}
        initial={booking({ id: 'b', title: 'Xe', start: '2026-12-08T08:00' })}
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it('booking: an overnight ride landing after the trip — no note on "Đến nơi"; a hotel check-out — note (PR #60 review)', () => {
    const trip = seed();
    const { unmount } = render(
      <BookingForm
        trip={trip}
        initial={booking({
          id: 'f',
          title: 'Bay đêm',
          type: 'flight',
          start: '2026-12-11T23:00',
          end: '2026-12-12T01:00',
        })}
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(NOTE)).toBeNull(); // same answer as the card and the section
    unmount();
    render(
      <BookingForm
        trip={trip}
        initial={booking({
          id: 'h',
          title: 'Khách sạn',
          type: 'hotel',
          start: '2026-12-10T14:00',
          end: '2026-12-13T12:00',
        })}
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getAllByText(NOTE)).toHaveLength(1); // the check-out only
  });

  it('the note’s live region exists before the warning appears (screen readers) (PR #60 review)', () => {
    const trip = seed();
    const { rerender } = render(<OutsideRangeNote trip={trip} date="2026-12-08" />);
    const region = screen.getByRole('status');
    expect(region.textContent).toBe('');
    rerender(<OutsideRangeNote trip={trip} date="2026-12-15" />);
    expect(screen.getByRole('status')).toBe(region); // same element, now filled
    expect(region.textContent).toMatch(NOTE);
  });

  it('expense: a date outside the range shows the note, in-range does not', () => {
    const trip = seed();
    const { unmount } = render(
      <ExpenseForm
        trip={trip}
        prefill={{ edit: exp({ date: '2026-11-30' }) }}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(NOTE)).toBeTruthy();
    unmount();
    render(
      <ExpenseForm
        trip={trip}
        prefill={{ edit: exp({ date: '2026-12-09' }) }}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});

const exp = (over: Partial<Expense>): Expense => ({
  id: 'e1',
  date: '2026-12-08',
  amount: 50_000,
  category: 'food',
  paymentMethod: 'cash',
  createdAt: '2026-12-08T00:00:00.000Z',
  ...over,
});

describe('persistent marks', () => {
  it('booking card carries the chip only for an outside booking', () => {
    const trip = seed({
      bookings: [
        booking({ id: 'in', title: 'Xe đi' }),
        booking({ id: 'out', title: 'Xe về muộn', start: '2026-12-15T08:00' }),
      ],
    });
    render(<BookingsView trip={trip} />);
    const inCard = screen.getByRole('article', { name: 'Xe đi' });
    const outCard = screen.getByRole('article', { name: 'Xe về muộn' });
    expect(within(inCard).queryByText(CHIP)).toBeNull();
    expect(within(outCard).getByText(CHIP)).toBeTruthy();
  });

  it('expense day group carries the chip only for an outside date', () => {
    const trip = seed({
      expenses: [exp({ id: 'a', date: '2026-12-08' }), exp({ id: 'b', date: '2026-11-30' })],
    });
    render(<ExpensesView trip={trip} onAdd={() => {}} onEdit={() => {}} />);
    // The "Nhóm" filter chip of the same name is not a day mark.
    const marks = screen
      .getAllByText(CHIP)
      .filter((el) => !el.closest('[data-testid="expense-filters"]'));
    expect(marks).toHaveLength(1);
  });
});

describe('"Ngoài kế hoạch" section in the itinerary', () => {
  it('renders nothing when every booking is inside the plan', () => {
    const trip = seed({ bookings: [booking({ id: 'in', title: 'Xe đi' })] });
    const { container } = render(<OutsidePlanSection trip={trip} onOpenBooking={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('collapsed by default with a visible count; expands to the outside rows', () => {
    const trip = seed({
      bookings: [
        booking({ id: 'in', title: 'Xe đi' }),
        booking({ id: 'out', title: 'Xe về muộn', start: '2026-12-15T08:00' }),
      ],
    });
    render(<OutsidePlanSection trip={trip} onOpenBooking={() => {}} />);
    const toggle = screen.getByRole('button', { name: /Ngoài kế hoạch \(1\)/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    // aria-controls only while its target exists (PR #60 review)
    expect(toggle.hasAttribute('aria-controls')).toBe(false);
    expect(screen.queryByText('Xe về muộn')).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const body = document.getElementById(toggle.getAttribute('aria-controls')!);
    expect(body?.textContent).toContain('Xe về muộn');
    expect(screen.getByText('Xe về muộn')).toBeTruthy();
    expect(screen.queryByText('Xe đi')).toBeNull();
  });

  it('counts bookings, not marks: a hotel outside at both ends is 1 (PR #60 review)', () => {
    const trip = seed({
      bookings: [
        booking({
          id: 'h',
          type: 'hotel',
          title: 'Khách sạn',
          start: '2026-12-12T14:00',
          end: '2026-12-13T12:00',
        }),
      ],
    });
    render(<OutsidePlanSection trip={trip} onOpenBooking={() => {}} />);
    expect(screen.getByRole('button', { name: 'Ngoài kế hoạch (1)' })).toBeTruthy();
  });

  it('tapping an outside row opens that booking for editing', () => {
    const trip = seed({
      bookings: [booking({ id: 'out', title: 'Xe về muộn', start: '2026-12-15T08:00' })],
    });
    const onOpen = vi.fn();
    render(<OutsidePlanSection trip={trip} onOpenBooking={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: /Ngoài kế hoạch/ }));
    fireEvent.click(screen.getByRole('button', { name: /Xe về muộn/ }));
    expect(onOpen).toHaveBeenCalledWith('out');
  });
});
