import type { Booking, Trip } from '../types/trip';

/** True when an ISO date ("YYYY-MM-DD") lies outside the trip's range. Both ends inclusive. */
export const isOutsideTrip = (trip: Pick<Trip, 'startDate' | 'endDate'>, date: string) =>
  date < trip.startDate || date > trip.endDate;

/** The distinct dates a booking touches: its start, and its end when set. */
export function bookingDates(b: Booking): string[] {
  const dates = [b.start.slice(0, 10), b.end?.slice(0, 10)];
  return [...new Set(dates.filter((d): d is string => Boolean(d)))];
}

/** A booking is "outside the plan" when any of its dates falls outside the trip range. */
export const bookingOutsideTrip = (trip: Pick<Trip, 'startDate' | 'endDate'>, b: Booking) =>
  bookingDates(b).some((d) => isOutsideTrip(trip, d));
