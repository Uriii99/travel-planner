import { z } from 'zod';
import { LIMITS } from './limits';

/**
 * Zod mirror of the Trip types — the server validates PUT bodies against this so malformed
 * JSON can never reach the database. Sizes are capped as defense in depth.
 */
const id = z.string().min(1).max(100);

/** YYYY-MM-DD that is also a REAL calendar date — regex alone lets 2026-13-45 through
 * and a poisoned expense date then bricks sync for the whole trip (review phase-3 1.1/2.7). */
export const isValidDate = (v: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const date = z.string().refine(isValidDate, { message: 'invalid calendar date' });
const time = z.string().regex(/^\d{2}:\d{2}$/);
/** Booking time: Vietnam wall-clock "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM" (datetime-local,
 * no offset). The date part must be a real calendar date — the UI slices it to place the
 * booking on a day, and a malformed value would otherwise land nowhere (GĐ4). */
export const isValidBookingTime = (v: string): boolean => {
  const m = /^(\d{4}-\d{2}-\d{2})(?:T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.exec(v);
  return !!m && isValidDate(m[1]!);
};
const bookingTime = z.string().refine(isValidBookingTime, { message: 'invalid booking time' });

/**
 * Booking end is not before its start. Both values may be date-only or carry a time:
 * when either side has no time, only the DATES are compared (a check-out "2026-03-10"
 * after a "2026-03-10T14:00" check-in is the same day, not "before"). Raw string
 * comparison got that wrong.
 */
export const bookingEndOk = (start: string, end?: string): boolean => {
  if (!end) return true;
  if (start.length <= 10 || end.length <= 10) return end.slice(0, 10) >= start.slice(0, 10);
  return end >= start;
};

export { LIMITS };
/** Money is integer VND — floats round-trip with rounding drift (README principle). */
const vnd = z.number().int().nonnegative().max(1e12);

const place = z.object({
  name: z.string().min(1).max(500),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().max(1000).optional(),
  mapsUrl: z.string().max(2000).optional(),
  pin: z.enum(['click', 'moved']).optional(),
});

const activity = z.object({
  id,
  title: z.string().min(1).max(500),
  startTime: time.optional(),
  endTime: time.optional(),
  place: place.optional(),
  category: z.enum(['sight', 'food', 'move', 'stay', 'shopping', 'other']),
  plannedCost: vnd.optional(),
  status: z.enum(['planned', 'done', 'skipped']),
  note: z.string().max(5000).optional(),
  journal: z.string().max(20000).optional(),
  link: z.string().max(2000).optional(),
});

const day = z.object({
  id,
  date,
  title: z.string().max(500).optional(),
  activities: z.array(activity).max(LIMITS.activitiesPerDay),
});

/** One list for a booking's planned method and an expense's method (review PR #82): a new
 *  method added in one place only would make the schema refuse the other. */
const paymentMethod = z.enum(['cash', 'transfer', 'card']);

const booking = z
  .object({
    id,
    type: z.enum(['flight', 'train', 'bus', 'hotel', 'rental', 'other']),
    title: z.string().min(1).max(500),
    start: bookingTime,
    end: bookingTime.optional(),
    code: z.string().max(100).optional(),
    place: place.optional(),
    cost: vnd.optional(),
    payment: paymentMethod.optional(),
    note: z.string().max(5000).optional(),
  })
  // Same-format strings compare chronologically; a check-out before check-in is a typo.
  .refine((b) => bookingEndOk(b.start, b.end), { message: 'booking ends before it starts' });

const expense = z.object({
  id,
  date,
  amount: z.number().int().positive().max(1e12),
  category: z.enum(['food', 'transport', 'stay', 'ticket', 'shopping', 'other']),
  paymentMethod,
  note: z.string().max(2000).optional(),
  activityId: id.optional(),
  bookingId: id.optional(),
  // Additive + optional (UI-3): stored trips without it stay valid, no D1 migration.
  source: z.literal('import').optional(),
  // Additive + optional too: 1 day is stored as absent, so the floor is 2.
  spreadDays: z.number().int().min(2).max(LIMITS.spreadDays).optional(),
  // Additive + optional too (no migration): absent on every entry stored before it.
  fixed: z.boolean().optional(),
  createdAt: z.string().max(50),
});

const checklistItem = z.object({
  id,
  text: z.string().min(1).max(500),
  group: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
  checked: z.boolean(),
});

export const tripSchema = z.object({
  id,
  name: z.string().min(1).max(300),
  startDate: date,
  endDate: date,
  budget: vnd.optional(),
  days: z.array(day).max(LIMITS.days),
  bookings: z.array(booking).max(LIMITS.bookings),
  expenses: z.array(expense).max(LIMITS.expenses),
  checklist: z.array(checklistItem).max(LIMITS.checklist),
  version: z.number().int().min(1),
  updatedAt: z.string().max(50),
});

/** PUT body is the trip itself; its `version` is the base the client edited from. */
