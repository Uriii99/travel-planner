import { parseVnd } from '../../lib/money';
import type { Booking, BookingType, Place } from '../../types/trip';
import { bookingEndOk, isValidBookingTime } from '../../types/tripSchema';

export const BOOKING_TYPES: BookingType[] = ['flight', 'train', 'bus', 'hotel', 'rental', 'other'];

export const BOOKING_TYPE_LABEL: Record<BookingType, string> = {
  flight: 'Máy bay',
  train: 'Tàu',
  bus: 'Xe khách',
  hotel: 'Khách sạn',
  rental: 'Thuê xe',
  other: 'Khác',
};

/**
 * The type to look things up by (icon, label, expense category). A booking written by a
 * newer app version can carry a type this build does not know yet (the PWA only updates
 * when the user accepts): treat it as "Khác" instead of crashing on a missing icon. The
 * stored type is never rewritten — editing such a booking keeps it.
 */
export const knownType = (type: string): BookingType =>
  (BOOKING_TYPES as string[]).includes(type) ? (type as BookingType) : 'other';

/** Form wording by type: a stay is "Nhận / Trả phòng", a rental "Nhận / Trả xe". */
export function bookingWords(type: string) {
  if (type === 'hotel')
    return {
      start: 'Nhận phòng',
      end: 'Trả phòng',
      place: 'Địa chỉ khách sạn',
      code: 'Mã đặt chỗ',
      cost: 'Giá',
    };
  if (type === 'rental')
    return {
      start: 'Nhận xe',
      end: 'Trả xe',
      place: 'Nơi nhận xe',
      code: 'Mã hợp đồng',
      cost: 'Giá thuê',
    };
  if (knownType(type) === 'other')
    return {
      start: 'Bắt đầu',
      end: 'Kết thúc',
      place: 'Địa điểm',
      code: 'Mã đặt chỗ',
      cost: 'Giá',
    };
  return { start: 'Khởi hành', end: 'Đến nơi', place: 'Địa điểm', code: 'Mã đặt chỗ', cost: 'Giá' };
}

export const MAX_VND = 1e12;

export type BookingFormValues = {
  type: BookingType;
  title: string;
  start: string;
  end: string;
  code: string;
  cost: string;
  /** Planned payment method; only kept while there is a price (#79). */
  payment?: Booking['payment'] | null;
  note: string;
  place: Place | null;
};

/**
 * First problem with the booking form, in Vietnamese, or null — the same rules the
 * Worker's Zod schema enforces, checked before saving so a bad booking can never reach
 * (and stall) the sync queue.
 */
export function validateBooking(v: BookingFormValues): string | null {
  if (!v.title.trim()) return 'Nhập tên đặt chỗ.';
  if (!isValidBookingTime(v.start)) return 'Chọn thời gian bắt đầu.';
  if (v.end && !isValidBookingTime(v.end)) return 'Thời gian kết thúc không hợp lệ.';
  if (!bookingEndOk(v.start, v.end || undefined)) return 'Kết thúc phải sau bắt đầu.';
  if (v.cost.trim()) {
    const n = parseVnd(v.cost);
    if (n === null || n > MAX_VND) return 'Giá chưa hợp lệ — thử kiểu 1tr5, 850k, 1.500.000.';
  }
  return null;
}

/** When a booking is over: its end (or start), a date-only value counting as the whole day. */
const finishedAt = (b: Booking): string => {
  const t = b.end || b.start;
  return t.length > 10 ? t : `${t}T23:59`;
};

/**
 * Bookings tab groups (spec §5.3): "Sắp tới" = not finished yet (incl. a stay in
 * progress), soonest first; "Đã qua" = finished, most recent first. `now` is Vietnam
 * wall-clock "YYYY-MM-DDTHH:MM" (nowInVietnamLocal) — same convention as stored times.
 */
export function splitBookings(
  bookings: Booking[],
  now: string,
): { upcoming: Booking[]; past: Booking[] } {
  const upcoming: Booking[] = [];
  const past: Booking[] = [];
  for (const b of bookings) (finishedAt(b) < now ? past : upcoming).push(b);
  upcoming.sort((a, b) => a.start.localeCompare(b.start));
  past.sort((a, b) => b.start.localeCompare(a.start));
  return { upcoming, past };
}

/** "08:30" from "YYYY-MM-DDTHH:MM" ("" for a date-only value). */
export const timeOf = (value: string): string => (value.length > 10 ? value.slice(11, 16) : '');

export function toBookingInput(v: BookingFormValues): Omit<Booking, 'id'> {
  const cost = v.cost.trim() ? parseVnd(v.cost) : null;
  return {
    type: v.type,
    title: v.title.trim(),
    start: v.start,
    end: v.end || undefined,
    code: v.code.trim() || undefined,
    cost: cost ?? undefined,
    payment: cost && v.payment ? v.payment : undefined,
    note: v.note.trim() || undefined,
    place: v.place ?? undefined,
  };
}
