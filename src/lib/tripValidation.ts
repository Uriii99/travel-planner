import { daysBetween, isValidDate } from './dates';

export const MAX_TRIP_DAYS = 60;
export const MAX_NAME_LENGTH = 100;

export type TripFormValues = { name: string; startDate: string; endDate: string; budget?: number };

/** First problem with the trip form, in Vietnamese, or null when valid. */
export function validateTripInput({ name, startDate, endDate }: TripFormValues): string | null {
  if (!name.trim()) return 'Nhập tên chuyến đi';
  if (name.trim().length > MAX_NAME_LENGTH) return `Tên tối đa ${MAX_NAME_LENGTH} ký tự`;
  if (!isValidDate(startDate) || !isValidDate(endDate)) return 'Chọn ngày bắt đầu và kết thúc';
  if (startDate > endDate) return 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu';
  if (daysBetween(startDate, endDate) + 1 > MAX_TRIP_DAYS)
    return `Chuyến đi tối đa ${MAX_TRIP_DAYS} ngày`;
  return null;
}
