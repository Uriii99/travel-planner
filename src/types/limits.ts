/**
 * Array caps of a trip document — the single source for both the Worker's Zod schema
 * (tripSchema.ts) and the client ops (store/tripOps.ts), so the app can never build a
 * trip the server rejects (a 400 would park the whole trip as invalid in the sync queue).
 * Kept free of imports so ops stay light (no Zod pulled in just for numbers).
 */
export const LIMITS = {
  days: 400,
  activitiesPerDay: 200,
  bookings: 500,
  expenses: 5000,
  checklist: 1000,
  /** Days one expense may be spread over — the longest trip (MAX_TRIP_DAYS). */
  spreadDays: 60,
} as const;
