import { isStayLike } from './bookingSpread';
import type { Booking, Trip } from '../types/trip';

/** True when an ISO date ("YYYY-MM-DD") lies outside the trip's range. Both ends inclusive. */
export const isOutsideTrip = (trip: Pick<Trip, 'startDate' | 'endDate'>, date: string) =>
  date < trip.startDate || date > trip.endDate;

/**
 * The distinct days a booking shows on in the plan — the same rule as bookingEventsOn: a
 * hotel / rental on its check-in (pick-up) and check-out (return) days, a ride on its departure day only (an
 * overnight flight landing after the trip still sits on its departure day, so it is not
 * "outside" — PR #60 review).
 */
export function bookingDates(b: Booking): string[] {
  const dates = [b.start.slice(0, 10), isStayLike(b.type) ? b.end?.slice(0, 10) : undefined];
  return [...new Set(dates.filter((d): d is string => Boolean(d)))];
}

/** A booking is "outside the plan" when any of its dates falls outside the trip range. */
export const bookingOutsideTrip = (trip: Pick<Trip, 'startDate' | 'endDate'>, b: Booking) =>
  bookingDates(b).some((d) => isOutsideTrip(trip, d));
