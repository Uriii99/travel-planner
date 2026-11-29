import { datesInRange } from '../lib/dates';
import type { Activity, Booking, ChecklistItem, Day, Expense, Trip } from '../types/trip';
import { insertionIndex } from '../lib/todayLogic';

export const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export type TripInput = { name: string; startDate: string; endDate: string; budget?: number };
export type ActivityInput = Omit<Activity, 'id' | 'status'> & { status?: Activity['status'] };

const touch = (trip: Trip): Trip => ({ ...trip, updatedAt: now() });

export function createTrip({ name, startDate, endDate, budget }: TripInput): Trip {
  return {
    id: newId(),
    name: name.trim(),
    startDate,
    endDate,
    days: datesInRange(startDate, endDate).map((date) => ({ id: newId(), date, activities: [] })),
    budget,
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
export function updateTripInfo(trip: Trip, { name, startDate, endDate, budget }: TripInput): Trip {
  const byDate = new Map(trip.days.map((d) => [d.date, d]));
  const days = datesInRange(startDate, endDate).map(
    (date) => byDate.get(date) ?? { id: newId(), date, activities: [] },
  );
  return touch({ ...trip, name: name.trim(), startDate, endDate, budget, days });
}

/**
 * Move the whole plan to new dates: day N keeps its title and activities and lands on
 * the N-th date of the new range. Extra new dates get empty days.
 */
export function shiftTripDates(trip: Trip, { name, startDate, endDate, budget }: TripInput): Trip {
  const days = datesInRange(startDate, endDate).map((date, i) => {
    const old = trip.days[i];
    return old ? { ...old, date } : { id: newId(), date, activities: [] };
  });
  return touch({ ...trip, name: name.trim(), startDate, endDate, budget, days });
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
  const next = {
    ...trip,
    days: trip.days.map((d) => ({
      ...d,
      activities: d.activities.filter((a) => a.id !== activityId),
    })),
    // Expenses keep their data but lose the dangling pointer (review phase-3 1.8).
    expenses: trip.expenses.map((e) =>
      e.activityId === activityId ? { ...e, activityId: undefined } : e,
    ),
    updatedAt: new Date().toISOString(),
  };
  return next;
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

export type ExpenseInput = Omit<Expense, 'id' | 'createdAt'>;

export function addExpense(trip: Trip, input: ExpenseInput): Trip {
  const expense: Expense = { ...input, id: newId(), createdAt: now() };
  return touch({ ...trip, expenses: [...trip.expenses, expense] });
}

export function updateExpense(
  trip: Trip,
  expenseId: string,
  patch: Partial<Omit<Expense, 'id' | 'createdAt'>>,
): Trip {
  return touch({
    ...trip,
    expenses: trip.expenses.map((e) => (e.id === expenseId ? { ...e, ...patch } : e)),
  });
}

export function deleteExpense(trip: Trip, expenseId: string): Trip {
  return touch({ ...trip, expenses: trip.expenses.filter((e) => e.id !== expenseId) });
}

/**
 * Move an activity to another day, inserted at a sensible position (time order for
 * timed activities — the "Dời sang ngày khác" action on the Today screen).
 */
export function moveActivityToDay(trip: Trip, activityId: string, toDayId: string): Trip {
  const target = trip.days.find((d) => d.id === toDayId);
  const found = findActivity(trip, activityId);
  if (!target || !found || target.id === found.day.id) return trip;
  // Moving a skipped activity to a new day means "vẫn muốn đi, chỉ là hôm khác" — keeping
  // 'skipped' would hide its map marker and done-button in the new day (review phase-3 1.3).
  const activity = { ...found.day.activities[found.index]!, status: 'planned' as const };
  const moved = moveActivity(
    trip,
    activityId,
    toDayId,
    insertionIndex(target.activities, activity),
  );
  // moveActivity copies the original object — patch the status on the copy in the target day.
  return {
    ...moved,
    days: moved.days.map((d) =>
      d.id === toDayId
        ? {
            ...d,
            activities: d.activities.map((a) =>
              a.id === activityId ? { ...a, status: 'planned' as const } : a,
            ),
          }
        : d,
    ),
  };
}

// ---------- Bookings (GĐ4) ----------

export type BookingInput = Omit<Booking, 'id'>;

export function addBooking(trip: Trip, input: BookingInput): Trip {
  const booking: Booking = { ...input, id: newId() };
  return {
    ...trip,
    bookings: [...trip.bookings, booking].sort((a, b) => a.start.localeCompare(b.start)),
    updatedAt: new Date().toISOString(),
  };
}

export function updateBooking(trip: Trip, bookingId: string, input: Partial<BookingInput>): Trip {
  return {
    ...trip,
    bookings: trip.bookings
      .map((b) => (b.id === bookingId ? { ...b, ...input } : b))
      .sort((a, b) => a.start.localeCompare(b.start)),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteBooking(trip: Trip, bookingId: string): Trip {
  return {
    ...trip,
    bookings: trip.bookings.filter((b) => b.id !== bookingId),
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Checklist (GĐ4) ----------

export function addChecklistItem(trip: Trip, text: string, group?: string): Trip {
  return {
    ...trip,
    checklist: [...trip.checklist, { id: newId(), text, group, checked: false }],
    updatedAt: new Date().toISOString(),
  };
}

export function updateChecklistItem(
  trip: Trip,
  itemId: string,
  input: Partial<Omit<ChecklistItem, 'id'>>,
): Trip {
  return {
    ...trip,
    checklist: trip.checklist.map((c) => (c.id === itemId ? { ...c, ...input } : c)),
    updatedAt: new Date().toISOString(),
  };
}

export function deleteChecklistItem(trip: Trip, itemId: string): Trip {
  return {
    ...trip,
    checklist: trip.checklist.filter((c) => c.id !== itemId),
    updatedAt: new Date().toISOString(),
  };
}

/** Replace the whole checklist — used when applying a template. */
export function applyChecklistTemplate(
  trip: Trip,
  items: { text: string; group?: string }[],
): Trip {
  return {
    ...trip,
    checklist: items.map((i) => ({ id: newId(), text: i.text, group: i.group, checked: false })),
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Duplicate (GĐ4) ----------

/**
 * Deep-copy a trip for reuse: new ids everywhere, fresh version, statuses/journals reset
 * (the copy is a PLAN, not a continuation), expenses dropped — copying spent money to a
 * new trip would corrupt its budget stats.
 */
export function duplicateTrip(trip: Trip, name?: string): Trip {
  const remapDay = new Map<string, string>();
  const days = trip.days.map((d) => {
    const id = newId();
    remapDay.set(d.id, id);
    return {
      ...d,
      id,
      activities: d.activities.map((a) => ({
        ...a,
        id: newId(),
        status: 'planned' as const,
        journal: undefined,
      })),
    };
  });
  return {
    ...trip,
    id: newId(),
    name: name ?? `${trip.name} (bản sao)`,
    days,
    bookings: trip.bookings.map((b) => ({ ...b, id: newId() })),
    expenses: [],
    checklist: trip.checklist.map((c) => ({ ...c, id: newId(), checked: false })),
    version: 1,
    updatedAt: new Date().toISOString(),
  };
}
