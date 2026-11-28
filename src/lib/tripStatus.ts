import type { Trip } from '../types/trip';

export type TripStatus = 'upcoming' | 'ongoing' | 'past';

type Range = Pick<Trip, 'startDate' | 'endDate'>;

/** `today` is YYYY-MM-DD in Vietnam time (see todayInVietnam). */
export function tripStatus(trip: Range, today: string): TripStatus {
  if (today < trip.startDate) return 'upcoming';
  if (today > trip.endDate) return 'past';
  return 'ongoing';
}

const RANK: Record<TripStatus, number> = { ongoing: 0, upcoming: 1, past: 2 };

/** Ongoing first, then upcoming (soonest first), then past (most recent first). */
export function sortTrips<T extends Range>(trips: T[], today: string): T[] {
  return [...trips].sort((a, b) => {
    const sa = tripStatus(a, today);
    const sb = tripStatus(b, today);
    if (sa !== sb) return RANK[sa] - RANK[sb];
    return sa === 'past'
      ? b.startDate.localeCompare(a.startDate)
      : a.startDate.localeCompare(b.startDate);
  });
}
