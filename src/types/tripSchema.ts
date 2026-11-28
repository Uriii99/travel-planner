import { z } from 'zod';

/**
 * Zod mirror of the Trip types — the server validates PUT bodies against this so malformed
 * JSON can never reach the database. Sizes are capped as defense in depth.
 */
const id = z.string().min(1).max(100);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);

const place = z.object({
  name: z.string().min(1).max(500),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().max(1000).optional(),
  mapsUrl: z.string().max(2000).optional(),
});

const activity = z.object({
  id,
  title: z.string().min(1).max(500),
  startTime: time.optional(),
  endTime: time.optional(),
  place: place.optional(),
  category: z.enum(['sight', 'food', 'move', 'stay', 'shopping', 'other']),
  plannedCost: z.number().nonnegative().max(1e12).optional(),
  status: z.enum(['planned', 'done', 'skipped']),
  note: z.string().max(5000).optional(),
  journal: z.string().max(20000).optional(),
  link: z.string().max(2000).optional(),
});

const day = z.object({
  id,
  date,
  title: z.string().max(500).optional(),
  activities: z.array(activity).max(200),
});

const booking = z.object({
  id,
  type: z.enum(['flight', 'train', 'bus', 'hotel', 'other']),
  title: z.string().min(1).max(500),
  start: z.string().max(50),
  end: z.string().max(50).optional(),
  code: z.string().max(100).optional(),
  place: place.optional(),
  cost: z.number().nonnegative().max(1e12).optional(),
  note: z.string().max(5000).optional(),
});

const expense = z.object({
  id,
  date,
  amount: z.number().nonnegative().max(1e12),
  category: z.enum(['food', 'transport', 'stay', 'ticket', 'shopping', 'other']),
  paymentMethod: z.enum(['cash', 'transfer', 'card']),
  note: z.string().max(2000).optional(),
  activityId: id.optional(),
  createdAt: z.string().max(50),
});

const checklistItem = z.object({
  id,
  text: z.string().min(1).max(500),
  group: z.string().max(200).optional(),
  checked: z.boolean(),
});

export const tripSchema = z.object({
  id,
  name: z.string().min(1).max(300),
  startDate: date,
  endDate: date,
  budget: z.number().nonnegative().max(1e12).optional(),
  days: z.array(day).max(400),
  bookings: z.array(booking).max(500),
  expenses: z.array(expense).max(5000),
  checklist: z.array(checklistItem).max(1000),
  version: z.number().int().min(1),
  updatedAt: z.string().max(50),
});

/** PUT body is the trip itself; its `version` is the base the client edited from. */
