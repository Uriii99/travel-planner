// @vitest-environment jsdom
/**
 * Bookings in the day timeline (owner-approved mockup booking-timeline.html): fixed,
 * read-only rows on Lịch trình (cards + desktop table) and Hôm nay — no tick, no drag,
 * not counted in progress; tapping one opens the booking's edit form in place.
 * All data invented.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../store/auth';
import { dismissToast } from '../../store/toast';
import { createTrip } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { stubDialog, stubMatchMedia, stubScrollIntoView } from '../../test/jsdom';
import type { Activity, Booking, Trip } from '../../types/trip';
import { bookingEventsOn } from '../bookings/bookingTimeline';
import { ActivityTable } from './ActivityTable';
import { TripPage } from './TripPage';

vi.mock('../../store/templates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../store/templates')>()),
  loadTemplates: async () => {},
}));

const act_ = (over: Partial<Activity> & { id: string; title: string }): Activity => ({
  category: 'sight',
  status: 'planned',
  ...over,
});

const FLIGHT: Booking = {
  id: 'f1',
  type: 'flight',
  title: 'Vé máy bay chiều đi VN1396',
  start: '2026-12-05T08:30',
  code: 'ABX92K',
};
const HOTEL: Booking = {
  id: 'h1',
  type: 'hotel',
  title: 'Mường Thanh Quy Nhơn',
  start: '2026-12-05T14:00',
  end: '2026-12-08T11:00',
  cost: 2_400_000,
};
const PLANE_BACK: Booking = {
  id: 'f2',
  type: 'flight',
  title: 'Vé máy bay chiều về VN1397',
  start: '2026-12-08T15:00',
};

function seed(): Trip {
  const trip = createTrip({ name: 'Quy Nhơn', startDate: '2026-12-05', endDate: '2026-12-08' });
  trip.days[0]!.activities = [
    act_({ id: 'lunch', title: 'Bánh xèo tôm nhảy', startTime: '11:30', category: 'food' }),
    act_({ id: 'beach', title: 'Tắm biển', startTime: '16:00' }),
  ];
  trip.days[3]!.activities = [
    act_({ id: 'cafe', title: 'Cà phê ven biển', startTime: '07:30', status: 'done' }),
    act_({ id: 'market', title: 'Chợ Lớn', startTime: '13:30' }),
    act_({ id: 'dinner', title: 'Hải sản', startTime: '18:00' }),
  ];
  trip.bookings = [FLIGHT, HOTEL, PLANE_BACK];
  useTrips.setState({ trips: [trip], hydrated: true });
  return trip;
}
const stored = () => useTrips.getState().trips[0]!;

/** Booking rows and activity cards of the visible timeline, in screen order. */
const timelineOrder = () =>
  [
    ...document.querySelectorAll<HTMLElement>('[data-booking-event], button[aria-label^="Kéo "]'),
  ].map((el) =>
    el.dataset.bookingEvent
      ? `[${el.dataset.bookingEvent}]`
      : el.getAttribute('aria-label')!.slice(4),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  stubMatchMedia(false);
  stubDialog();
  stubScrollIntoView();
  localStorage.clear();
  useAuth.setState({ user: { id: 'u', username: 'an' }, status: 'authed' } as never);
});
afterEach(() => {
  cleanup();
  dismissToast();
  vi.useRealTimers();
});

describe('Lịch trình: bookings on the day timeline', () => {
  beforeEach(() => vi.setSystemTime(new Date('2026-11-20T09:00:00+07:00'))); // before the trip

  it('rows sit between the activities by time; the old chip row is gone', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    expect(timelineOrder()).toEqual(['[f1:go]', 'Bánh xèo tôm nhảy', '[h1:in]', 'Tắm biển']);
    // no chip row any more (it carried the code as a tooltip)
    expect(document.querySelector('[title="Mã: ABX92K"]')).toBeNull();
    const flight = screen.getByRole('button', { name: /Máy bay lúc 08:30: Vé máy bay chiều đi/ });
    expect(flight.textContent).toContain('Mã ABX92K');
    expect(screen.getByRole('button', { name: /Nhận phòng lúc 14:00: Mường Thanh/ })).toBeTruthy();
  });

  it('a booking row has no tick, no drag handle, no order number; activities keep 1, 2', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const rows = [...document.querySelectorAll<HTMLElement>('[data-booking-row]')];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(within(row).queryByRole('button', { name: /^Kéo/ })).toBeNull();
      expect(within(row).queryByRole('checkbox')).toBeNull();
      expect(row.textContent).not.toMatch(/\b[12]\b(?!\d|:)/);
    }
    expect(document.getElementById('card-beach')!.textContent).toContain('2');
  });

  it('check-out shows on the leaving day, and the tap opens the edit form in place', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    fireEvent.click(screen.getByRole('tab', { name: /Ngày 4/ }));
    expect(timelineOrder()).toEqual([
      'Cà phê ven biển',
      '[h1:out]',
      'Chợ Lớn',
      '[f2:go]',
      'Hải sản',
    ]);
    fireEvent.click(screen.getByRole('button', { name: /Trả phòng lúc 11:00: Mường Thanh/ }));
    const dialog = screen.getByRole('dialog', { name: 'Sửa đặt chỗ' });
    const title = within(dialog).getByLabelText(/Tên/) as HTMLInputElement;
    expect(title.value).toBe('Mường Thanh Quy Nhơn');
    fireEvent.change(title, { target: { value: 'Mường Thanh Luxury' } });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    });
    // still one booking, edited in place — nothing copied into the activities
    expect(stored().bookings.find((b) => b.id === 'h1')!.title).toBe('Mường Thanh Luxury');
    expect(stored().bookings).toHaveLength(3);
    expect(stored().days[3]!.activities).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: /Trả phòng lúc 11:00: Mường Thanh Luxury/ }),
    ).toBeTruthy();
  });

  it('desktop table: booking rows interleave by time and open the booking', () => {
    const trip = seed();
    const onOpenBooking = vi.fn();
    render(
      <ActivityTable
        activities={trip.days[0]!.activities}
        events={bookingEventsOn(trip.bookings, trip.days[0]!.date)}
        onOpenBooking={onOpenBooking}
        dayIndex={0}
        selectedId={null}
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
    const rows = within(screen.getByTestId('activity-table'))
      .getAllByRole('row')
      .slice(1)
      .map((r) => (r.hasAttribute('data-booking-row') ? 'BK' : 'ACT'));
    expect(rows).toEqual(['BK', 'ACT', 'BK', 'ACT']);
    fireEvent.click(screen.getByRole('button', { name: /Nhận phòng lúc 14:00/ }));
    expect(onOpenBooking).toHaveBeenCalledWith('h1');
    // the booking rows carry no edit/delete icons of their own
    const bookingRow = document.querySelector('[data-booking-row]')!;
    expect(within(bookingRow as HTMLElement).queryByRole('button', { name: /^Xóa/ })).toBeNull();
  });
});

describe('booking price on the row (like an activity card)', () => {
  beforeEach(() => vi.setSystemTime(new Date('2026-11-20T09:00:00+07:00')));

  it('shows the price on check-in, not again on check-out; none when there is no price', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    const checkin = screen.getByRole('button', { name: /Nhận phòng lúc 14:00: Mường Thanh/ });
    expect(checkin.textContent).toContain('2,4tr');
    expect(checkin.getAttribute('aria-label')).toContain('giá 2.400.000');
    const flight = screen.getByRole('button', { name: /Máy bay lúc 08:30/ });
    expect(flight.textContent).not.toMatch(/\d(k|tr)$/);
    fireEvent.click(screen.getByRole('tab', { name: /Ngày 4/ }));
    const checkout = screen.getByRole('button', { name: /Trả phòng lúc 11:00: Mường Thanh/ });
    expect(checkout.textContent).not.toContain('2,4tr');
    expect(checkout.getAttribute('aria-label')).not.toContain('giá');
  });

  it('desktop table puts it in the Chi phí column', () => {
    const trip = seed();
    render(
      <ActivityTable
        activities={trip.days[0]!.activities}
        events={bookingEventsOn(trip.bookings, trip.days[0]!.date)}
        dayIndex={0}
        selectedId={null}
        onSelect={() => {}}
        onEdit={() => {}}
      />,
    );
    const rows = [...document.querySelectorAll<HTMLTableRowElement>('tr[data-booking-row]')];
    expect(rows.map((r) => r.cells[3]!.textContent)).toEqual(['–', '2.400.000đ']);
    expect(rows.every((r) => r.cells.length === 5)).toBe(true);
  });
});

describe('Hôm nay: bookings in the remaining list, outside the progress', () => {
  beforeEach(() => vi.setSystemTime(new Date('2026-12-08T12:00:00+07:00'))); // day 4, noon

  it('listed by time, a passed one tagged "Đã qua", progress counts activities only', () => {
    const trip = seed();
    render(<TripPage id={trip.id} />);
    expect(screen.getByText('1/3 hoạt động đã đi')).toBeTruthy();
    expect(screen.getByText('Đặt chỗ không tính vào tiến độ')).toBeTruthy();
    const rest = screen.getByRole('region', { name: /Còn lại hôm nay \(1\)/ });
    const items = [...rest.querySelectorAll<HTMLElement>('[data-booking-event]')].map(
      (el) => el.dataset.bookingEvent,
    );
    expect(items).toEqual(['h1:out', 'f2:go']);
    const checkout = within(rest).getByRole('button', { name: /Trả phòng lúc 11:00/ });
    expect(checkout.textContent).toContain('Đã qua');
    const plane = within(rest).getByRole('button', { name: /Máy bay lúc 15:00/ });
    expect(plane.textContent).not.toContain('Đã qua');
    // "Hải sản" (18:00) comes after both bookings in the same list
    const html = rest.innerHTML;
    expect(html.indexOf('f2:go')).toBeLessThan(html.indexOf('Hải sản'));
    // the booking is not a stop: tapping it edits the booking, it never gets ticked
    fireEvent.click(plane);
    expect(screen.getByRole('dialog', { name: 'Sửa đặt chỗ' })).toBeTruthy();
    expect(stored().days[3]!.activities.map((a) => a.status)).toEqual([
      'done',
      'planned',
      'planned',
    ]);
  });
});
