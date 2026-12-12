/**
 * Issue #94: the whole itinerary as table rows — one row per activity and per booking row,
 * in the order the screen shows. Headers are the ones the importer reads back
 * (lib/import/columns.ts). Re-import is a bonus: booking rows come back as activities.
 */
import {
  bookingEventCost,
  bookingEventLabel,
  bookingEventsOn,
  mergeTimeline,
  type BookingEvent,
} from '../features/bookings/bookingTimeline';
import { timeOf } from '../features/bookings/bookingTypes';
import { CATEGORIES, STATUS_LABEL } from '../features/itinerary/categories';
import type { Activity, Trip } from '../types/trip';
import { pinMapsUrl } from './maps';
import { formatVnd } from './money';
import { bookingDates, isOutsideTrip } from './tripRange';

export const ITINERARY_HEADER = [
  'Ngày thứ',
  'Ngày',
  'Giờ bắt đầu',
  'Giờ kết thúc',
  'Loại',
  'Hoạt động',
  'Thông tin',
  'Địa điểm',
  'Địa chỉ',
  'Chi phí',
  'Trạng thái',
  'Ghi chú',
  'Link',
];

type Row = (string | number)[];

const ddmmyyyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function activityRow(dayNo: number, date: string, a: Activity): Row {
  return [
    dayNo,
    ddmmyyyy(date),
    a.startTime ?? '',
    a.endTime ?? '',
    `Hoạt động · ${CATEGORIES[a.category].label}`,
    a.title,
    // The activity's own link (a ticket page…) goes in "Link" when there is no place;
    // next to a place it is kept here, as the Link column holds the place (PR #96 review).
    a.place && a.link ? `Link: ${a.link}` : '',
    a.place?.name ?? '',
    a.place?.address ?? '',
    a.plannedCost ?? '',
    STATUS_LABEL[a.status],
    a.note ?? '',
    // The pin's own spot: a moved link place is exported at its moved point, so re-importing
    // the file pins it there, not at Google's original spot (PR #96 review).
    a.place ? pinMapsUrl(a.place) : (a.link ?? ''),
  ];
}

function bookingRow(dayNo: number | '', date: string, ev: BookingEvent): Row {
  const b = ev.booking;
  const cost = bookingEventCost(ev);
  // A trip (flight, train, bus, other) keeps its arrival: same day → "Giờ kết thúc",
  // another day → "đến dd/mm hh:mm" in "Thông tin" (PR #96 review).
  const arrival = ev.kind === 'depart' && b.end ? b.end : '';
  const sameDay = arrival.slice(0, 10) === b.start.slice(0, 10);
  const info = [
    ev.kind === 'checkin' && b.end
      ? `đến ${ddmm(b.end)}`
      : ev.kind === 'checkout'
        ? `nhận ${ddmm(b.start)}`
        : arrival && !sameDay
          ? `đến ${ddmm(arrival)}${timeOf(arrival) ? ` ${timeOf(arrival)}` : ''}`
          : '',
    b.code ? `Mã ${b.code}` : '',
    // The price goes in "Thông tin" (not read by the importer), not "Chi phí": re-importing
    // the file must not add the booking's price again as an activity cost (PR #96 review).
    cost ? `Giá ${formatVnd(cost)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return [
    dayNo,
    ddmmyyyy(date),
    ev.time,
    arrival && sameDay ? timeOf(arrival) : '',
    `Đặt chỗ · ${bookingEventLabel(ev)}`,
    b.title,
    info,
    b.place?.name ?? '',
    b.place?.address ?? '',
    '',
    'Đã đặt',
    b.note ?? '',
    b.place ? pinMapsUrl(b.place) : '',
  ];
}

/** Rows in screen order: each day's activities and booking rows merged by time, then the
 *  bookings dated outside the plan (listed in date order, as the screen lists them). */
export function itineraryRows(trip: Trip): Row[] {
  const rows: Row[] = [];
  trip.days.forEach((day, i) => {
    const items = mergeTimeline(day.activities, bookingEventsOn(trip.bookings, day.date));
    if (items.length === 0) {
      // "Thông tin" is not read by the importer, so re-importing skips this row (PR #96 review).
      rows.push([
        i + 1,
        ddmmyyyy(day.date),
        '',
        '',
        '',
        '',
        'Chưa có hoạt động',
        '',
        '',
        '',
        '',
        '',
        '',
      ]);
      return;
    }
    for (const item of items) {
      rows.push(
        item.kind === 'activity'
          ? activityRow(i + 1, day.date, item.activity)
          : bookingRow(i + 1, day.date, item.event),
      );
    }
  });
  const outside = [...new Set(trip.bookings.flatMap(bookingDates))]
    .filter((d) => isOutsideTrip(trip, d))
    .sort();
  for (const date of outside) {
    for (const ev of bookingEventsOn(trip.bookings, date)) rows.push(bookingRow('', date, ev));
  }
  return rows;
}
