import { rekeyTrip } from '../store/tripOps';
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
  if (trip.endDate < trip.startDate)
    return { ok: false, error: 'Ngày kết thúc trước ngày bắt đầu.' };
  return { ok: true, trip: rekeyTrip(trip) };
}
