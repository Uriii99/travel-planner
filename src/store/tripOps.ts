import { datesInRange } from '../lib/dates';
import type { Activity, Day, Trip } from '../types/trip';

export const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export type TripInput = { name: string; startDate: string; endDate: string };
export type ActivityInput = Omit<Activity, 'id' | 'status'> & { status?: Activity['status'] };

const touch = (trip: Trip): Trip => ({ ...trip, updatedAt: now() });

export function createTrip({ name, startDate, endDate }: TripInput): Trip {
  return {
    id: newId(),
    name: name.trim(),
    startDate,
    endDate,
    days: datesInRange(startDate, endDate).map((date) => ({ id: newId(), date, activities: [] })),
    bookings: [],
    expenses: [],
    checklist: [],
    version: 1,
    updatedAt: now(),
  };
}

/** Days that would be removed (and still hold activities) if the trip moved to the new range. */
export function daysLostByRange(trip: Trip, startDate: string, endDate: string): Day[] {
  const keep = new Set(datesInRange(startDate, endDate));
  return trip.days.filter((d) => !keep.has(d.date) && d.activities.length > 0);
}

/** Change trip info; days keep their activities when their date stays in range. */
export function updateTripInfo(trip: Trip, { name, startDate, endDate }: TripInput): Trip {
  const byDate = new Map(trip.days.map((d) => [d.date, d]));
  const days = datesInRange(startDate, endDate).map(
    (date) => byDate.get(date) ?? { id: newId(), date, activities: [] },
  );
  return touch({ ...trip, name: name.trim(), startDate, endDate, days });
}

/**
 * Move the whole plan to new dates: day N keeps its title and activities and lands on
 * the N-th date of the new range. Extra new dates get empty days.
 */
export function shiftTripDates(trip: Trip, { name, startDate, endDate }: TripInput): Trip {
  const days = datesInRange(startDate, endDate).map((date, i) => {
    const old = trip.days[i];
    return old ? { ...old, date } : { id: newId(), date, activities: [] };
  });
  return touch({ ...trip, name: name.trim(), startDate, endDate, days });
}

/** Days dropped (and still holding activities) when shifting to a shorter range. */
export function daysLostByShift(trip: Trip, startDate: string, endDate: string): Day[] {
  const count = datesInRange(startDate, endDate).length;
  return trip.days.slice(count).filter((d) => d.activities.length > 0);
}

const mapDay = (trip: Trip, dayId: string, fn: (d: Day) => Day): Trip =>
  touch({ ...trip, days: trip.days.map((d) => (d.id === dayId ? fn(d) : d)) });

export function setDayTitle(trip: Trip, dayId: string, title: string): Trip {
  return mapDay(trip, dayId, (d) => ({ ...d, title: title.trim() || undefined }));
}

export function addActivity(trip: Trip, dayId: string, input: ActivityInput): Trip {
  const activity: Activity = { ...input, id: newId(), status: input.status ?? 'planned' };
  return mapDay(trip, dayId, (d) => ({ ...d, activities: [...d.activities, activity] }));
}

export function findActivity(trip: Trip, activityId: string): { day: Day; index: number } | null {
  for (const day of trip.days) {
    const index = day.activities.findIndex((a) => a.id === activityId);
    if (index >= 0) return { day, index };
  }
  return null;
}

export function updateActivity(
  trip: Trip,
  activityId: string,
  patch: Partial<Omit<Activity, 'id'>>,
): Trip {
  return touch({
    ...trip,
    days: trip.days.map((d) => ({
      ...d,
      activities: d.activities.map((a) => (a.id === activityId ? { ...a, ...patch } : a)),
    })),
  });
}

export function deleteActivity(trip: Trip, activityId: string): Trip {
  return touch({
    ...trip,
    days: trip.days.map((d) => ({
      ...d,
      activities: d.activities.filter((a) => a.id !== activityId),
    })),
  });
}

/** Move an activity to `toIndex` within `toDayId` (same or another day). Index is clamped. */
export function moveActivity(
  trip: Trip,
  activityId: string,
  toDayId: string,
  toIndex?: number,
): Trip {
  const found = findActivity(trip, activityId);
  if (!found || !trip.days.some((d) => d.id === toDayId)) return trip;
  const activity = found.day.activities[found.index]!;
  const days = trip.days.map((d) => ({
    ...d,
    activities: d.activities.filter((a) => a.id !== activityId),
  }));
  return touch({
    ...trip,
    days: days.map((d) => {
      if (d.id !== toDayId) return d;
      const acts = [...d.activities];
      const at = Math.min(Math.max(toIndex ?? acts.length, 0), acts.length);
      acts.splice(at, 0, activity);
      return { ...d, activities: acts };
    }),
  });
}

/** Sort a day by start time; activities without a time keep their order at the end. */
export function sortDayByTime(trip: Trip, dayId: string): Trip {
  return mapDay(trip, dayId, (d) => {
    const timed = d.activities.filter((a) => a.startTime);
    const untimed = d.activities.filter((a) => !a.startTime);
    timed.sort((a, b) => a.startTime!.localeCompare(b.startTime!));
    return { ...d, activities: [...timed, ...untimed] };
  });
}
