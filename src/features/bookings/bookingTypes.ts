import { parseVnd } from '../../lib/money';
import type { Booking, BookingType, Place } from '../../types/trip';
import { bookingEndOk, isValidBookingTime } from '../../types/tripSchema';

export const BOOKING_TYPES: BookingType[] = ['flight', 'train', 'bus', 'hotel', 'other'];

export const BOOKING_TYPE_LABEL: Record<BookingType, string> = {
  flight: 'Máy bay',
  train: 'Tàu',
  bus: 'Xe khách',
  hotel: 'Khách sạn',
  other: 'Khác',
};

export const MAX_VND = 1e12;

export type BookingFormValues = {
  type: BookingType;
  title: string;
  start: string;
  end: string;
  code: string;
  cost: string;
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

export function toBookingInput(v: BookingFormValues): Omit<Booking, 'id'> {
  const cost = v.cost.trim() ? parseVnd(v.cost) : null;
  return {
    type: v.type,
    title: v.title.trim(),
    start: v.start,
    end: v.end || undefined,
    code: v.code.trim() || undefined,
    cost: cost ?? undefined,
    note: v.note.trim() || undefined,
    place: v.place ?? undefined,
  };
}
