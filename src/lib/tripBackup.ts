import { rekeyTrip } from '../store/tripOps';
import { datesInRange } from './dates';
import { validateTripInput } from './tripValidation';
import type { Trip } from '../types/trip';
import { tripSchema } from '../types/tripSchema';

/** Backup files above this are rejected before parsing (a real trip is well under 1 MB,
 * which is also the server's body limit — a bigger file could never sync anyway). */
export const MAX_BACKUP_BYTES = 1_000_000;

export function exportTripJson(trip: Trip): string {
  return JSON.stringify(trip, null, 2);
}

export type ImportResult = { ok: true; trip: Trip } | { ok: false; error: string };

/**
 * Parse a JSON backup with the SAME Zod schema the Worker enforces on PUT — a file that
 * passes here can always sync; one that would not is refused up front instead of
 * poisoning the sync queue. The restored trip gets fresh ids (see rekeyTrip) so
 * importing your own backup never overwrites or collides with the original.
 */
export function importTripJson(text: string): ImportResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'File quá lớn (tối đa 1 MB).' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File không phải JSON hợp lệ.' };
  }
  const parsed = tripSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, error: 'File không đúng định dạng chuyến đi xuất từ app này.' };
  const trip = parsed.data as Trip;
  // The schema is the Worker's floor; the app's own trip rules are stricter (name ≤ 100,
  // ≤ 60 days). A backup must satisfy both, or the restored trip can't be edited.
  const invalid = validateTripInput(trip);
  if (invalid) return { ok: false, error: `File không hợp lệ: ${invalid.toLowerCase()}.` };
  // One day per date of the range, in order — the itinerary indexes days by position.
  const expected = datesInRange(trip.startDate, trip.endDate);
  if (trip.days.length !== expected.length || trip.days.some((d, i) => d.date !== expected[i]))
    return { ok: false, error: 'File không hợp lệ: danh sách ngày không khớp ngày đi/về.' };
  return { ok: true, trip: rekeyTrip(trip) };
}
