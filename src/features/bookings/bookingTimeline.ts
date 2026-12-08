import { isStayLike } from '../../lib/bookingSpread';
import { formatVnd } from '../../lib/money';
import type { Booking } from '../../types/trip';
import { BOOKING_TYPE_LABEL, knownType, timeOf } from './bookingTypes';

/**
 * Bookings inside a day's timeline (owner-approved mockup booking-timeline.html).
 * Bookings are NEVER copied into activities: the itinerary and "Hôm nay" only read
 * `trip.bookings` and place virtual, read-only rows by time. One source of truth: edit
 * or delete the booking and every view follows.
 *
 * - flight / train / bus / other: one row on the departure day, at the departure time.
 * - hotel: "Nhận phòng" on the arrival day (start) and "Trả phòng" on the leaving day
 *   (end) — two rows, one booking.
 * - rental: the same pair, "Nhận xe" / "Trả xe" (mockup booking-rental-split §1).
 */
export type BookingEventKind = 'depart' | 'checkin' | 'checkout';

export type BookingEvent = {
  /** Stable React key: booking id + which end of it. */
  key: string;
  booking: Booking;
  kind: BookingEventKind;
  /** "HH:MM", or "" for a date-only booking ("Trong ngày"). */
  time: string;
};

// Same minute: leave the hotel before the ride that takes you away, and arrive (ride)
// before checking in.
const RANK: Record<BookingEventKind, number> = { checkout: 0, depart: 1, checkin: 2 };

/** The booking rows of one day, in time order — date-only ones first. */
export function bookingEventsOn(bookings: Booking[], date: string): BookingEvent[] {
  const out: BookingEvent[] = [];
  for (const b of bookings) {
    if (isStayLike(b.type)) {
      if (b.start.slice(0, 10) === date)
        out.push({ key: `${b.id}:in`, booking: b, kind: 'checkin', time: timeOf(b.start) });
      if (b.end && b.end.slice(0, 10) === date)
        out.push({ key: `${b.id}:out`, booking: b, kind: 'checkout', time: timeOf(b.end) });
    } else if (b.start.slice(0, 10) === date) {
      out.push({ key: `${b.id}:go`, booking: b, kind: 'depart', time: timeOf(b.start) });
    }
  }
  out.sort((x, y) => x.time.localeCompare(y.time) || RANK[x.kind] - RANK[y.kind]);
  // RANK is for rows of DIFFERENT bookings. One stay with both rows in the same slot (a
  // day-use hotel, both untimed) must still read check-in first: swap such a pair in
  // place (review PR #55).
  for (let i = 0; i < out.length; i++) {
    const ev = out[i]!;
    if (ev.kind !== 'checkout') continue;
    const j = out.findIndex(
      (x, k) => k > i && x.kind === 'checkin' && x.booking.id === ev.booking.id,
    );
    if (j > i && out[j]!.time === ev.time) [out[i], out[j]] = [out[j]!, ev];
  }
  return out;
}

/** Visible label of a row: "Nhận phòng" / "Trả phòng" / the transport type. */
export function bookingEventLabel(ev: BookingEvent): string {
  const car = ev.booking.type === 'rental';
  if (ev.kind === 'checkin') return car ? 'Nhận xe' : 'Nhận phòng';
  if (ev.kind === 'checkout') return car ? 'Trả xe' : 'Trả phòng';
  const type = knownType(ev.booking.type);
  return type === 'other' ? 'Đặt chỗ' : BOOKING_TYPE_LABEL[type];
}

/**
 * Price shown on this row, like the planned cost on an activity card — on the row where
 * the booking starts only: a hotel's "Trả phòng" row repeats nothing, so one stay never
 * reads as two charges.
 */
export function bookingEventCost(ev: BookingEvent): number | undefined {
  return ev.kind === 'checkout' ? undefined : ev.booking.cost || undefined;
}

/** Full accessible name of a row — type, time, title, price, and what tapping it does. */
export function bookingEventAria(ev: BookingEvent): string {
  const when = ev.time ? `lúc ${ev.time}` : 'trong ngày';
  const cost = bookingEventCost(ev);
  const price = cost ? `, giá ${formatVnd(cost)}` : '';
  return `Đặt chỗ — ${bookingEventLabel(ev)} ${when}: ${ev.booking.title}${price}. Mở để sửa`;
}

/** Selection id of a booking on the map / timeline — kept apart from activity ids; its
 *  first timeline row of the day carries `card-${id}` for the map → list scroll. */
export const bookingSelectId = (bookingId: string) => `bk-${bookingId}`;

export type TimelineItem<A> =
  { kind: 'activity'; activity: A; index: number } | { kind: 'booking'; event: BookingEvent };

/**
 * Merge booking rows into the activity list WITHOUT reordering the activities (their
 * order is the user's, set by drag). A row sits right after the last activity whose start
 * time is ≤ its own (decision 4: fixed by time, never dragged); activities with no time
 * do not move it, and a date-only booking opens the day.
 */
export function mergeTimeline<A extends { startTime?: string }>(
  activities: A[],
  events: BookingEvent[],
): TimelineItem<A>[] {
  const slotOf = (ev: BookingEvent) => {
    if (!ev.time) return 0;
    let slot = 0;
    activities.forEach((a, i) => {
      if (a.startTime && a.startTime <= ev.time) slot = i + 1;
    });
    return slot;
  };
  const slots = events.map(slotOf);
  const out: TimelineItem<A>[] = [];
  for (let i = 0; i <= activities.length; i++) {
    events.forEach((event, j) => {
      if (slots[j] === i) out.push({ kind: 'booking', event });
    });
    if (i < activities.length) out.push({ kind: 'activity', activity: activities[i]!, index: i });
  }
  return out;
}
