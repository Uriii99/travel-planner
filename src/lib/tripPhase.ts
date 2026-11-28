import { daysBetween, todayInVietnam } from './dates';

/**
 * Where a trip sits relative to "right now" — the clock behind the Today screen.
 * All boundaries are evaluated in Asia/Ho_Chi_Minh regardless of the device timezone,
 * because the trip happens in Vietnam even when the traveller's phone is not.
 *
 * - `before`: today < startDate. `daysUntil` counts whole days until the start date
 *   (1 = the trip starts tomorrow).
 * - `during`: startDate <= today <= endDate. `dayIndex` is 0-based within trip.days;
 *   `date` is today's Vietnamese date. On the LAST day, dayIndex is the final index
 *   even a minute before midnight — the day ends at 00:00 +07:00, never earlier.
 * - `after`: today > endDate.
 */
export type TripPhase =
  | { phase: 'before'; daysUntil: number }
  | { phase: 'during'; dayIndex: number; date: string }
  | { phase: 'after' };

export function getTripPhase(
  trip: { startDate: string; endDate: string },
  now: Date = new Date(),
): TripPhase {
  const today = todayInVietnam(now);
  if (today < trip.startDate)
    return { phase: 'before', daysUntil: daysBetween(today, trip.startDate) };
  if (today > trip.endDate) return { phase: 'after' };
  return { phase: 'during', dayIndex: daysBetween(trip.startDate, today), date: today };
}
