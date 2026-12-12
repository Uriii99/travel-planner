/**
 * Issue #94: the whole itinerary as a CSV table — one row per activity and per booking row,
 * in the order the screen shows. Headers are the ones the importer reads back
 * (lib/import/columns.ts); cells go through csvCell (quoted, formula-safe).
 */
import {
  bookingEventCost,
  bookingEventLabel,
  bookingEventsOn,
  mergeTimeline,
  type BookingEvent,
} from '../features/bookings/bookingTimeline';
import { CATEGORIES, STATUS_LABEL } from '../features/itinerary/categories';
import type { Activity, Trip } from '../types/trip';
import { csvCell } from './expenseReport';
import { googleMapsUrl } from './maps';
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
    '',
    a.place?.name ?? '',
    a.place?.address ?? '',
    a.plannedCost ?? '',
    STATUS_LABEL[a.status],
    a.note ?? '',
    a.place ? googleMapsUrl(a.place) : '',
  ];
}

function bookingRow(dayNo: number | '', date: string, ev: BookingEvent): Row {
  const b = ev.booking;
  const info = [
    ev.kind === 'checkin' && b.end
      ? `đến ${ddmm(b.end)}`
      : ev.kind === 'checkout'
        ? `nhận ${ddmm(b.start)}`
        : '',
    b.code ? `Mã ${b.code}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return [
    dayNo,
    ddmmyyyy(date),
    ev.time,
    '',
    `Đặt chỗ · ${bookingEventLabel(ev)}`,
    b.title,
    info,
    b.place?.name ?? '',
    b.place?.address ?? '',
    bookingEventCost(ev) ?? '',
    'Đã đặt',
    b.note ?? '',
    b.place ? googleMapsUrl(b.place) : '',
  ];
}

/** Rows in screen order: each day's activities and booking rows merged by time, then the
 *  bookings dated outside the plan (listed in date order, as the screen lists them). */
export function itineraryRows(trip: Trip): Row[] {
  const rows: Row[] = [];
  trip.days.forEach((day, i) => {
    const items = mergeTimeline(day.activities, bookingEventsOn(trip.bookings, day.date));
    if (items.length === 0) {
      rows.push([
        i + 1,
        ddmmyyyy(day.date),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'Chưa có hoạt động',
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

/** The whole trip as CSV: UTF-8 BOM (Excel reads Vietnamese), CRLF line ends. */
export function itineraryCsv(trip: Trip): string {
  const lines = [ITINERARY_HEADER, ...itineraryRows(trip)].map((r) => r.map(csvCell).join(','));
  return '\uFEFF' + lines.join('\r\n');
}
