import { bookingExpenseFields, followsBooking } from '../lib/bookingSpread';
import { addDays, datesInRange } from '../lib/dates';
import type { Activity, Booking, ChecklistItem, Day, Expense, Trip } from '../types/trip';
import { insertionIndex } from '../lib/todayLogic';
import { MAX_NAME_LENGTH } from '../lib/tripValidation';
import { LIMITS } from '../types/limits';

/**
 * Room left before a schema cap. Ops refuse to grow a list past the Worker's Zod limit:
 * one item too many would 400 the next PUT and park the whole trip as invalid. UIs read
 * these to explain why nothing was added.
 */
export const roomFor = {
  bookings: (t: Trip) => Math.max(0, LIMITS.bookings - t.bookings.length),
  checklist: (t: Trip) => Math.max(0, LIMITS.checklist - t.checklist.length),
  expenses: (t: Trip) => Math.max(0, LIMITS.expenses - t.expenses.length),
};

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
/**
 * Budget only — days, dates and everything else untouched. updateTripInfo rebuilds the
 * days from the date range, which would drop days outside it (or invent days for a trip
 * imported without any) on a budget-only edit (review PR #55).
 */
export function setTripBudget(trip: Trip, budget: number | undefined): Trip {
  if (trip.budget === budget) return trip;
  return touch({ ...trip, budget });
}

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

/**
 * Expenses whose activity is no longer in the trip (a day dropped by a shorter range) lose
 * the link, so no lookup or "open activity" action points at nothing.
 */
export function unlinkDroppedActivities(trip: Trip): Trip {
  const ids = new Set(trip.days.flatMap((d) => d.activities.map((a) => a.id)));
  return {
    ...trip,
    expenses: trip.expenses.map((e) => {
      if (!e.activityId || ids.has(e.activityId)) return e;
      const plain = { ...e };
      delete plain.activityId;
      return plain;
    }),
  };
}

/** A booking with its dates moved by n days; the clock times stay as they are. */
export function moveBookingDates(b: Booking, n: number): Booking {
  const move = (s: string) => `${addDays(s.slice(0, 10), n)}${s.slice(10)}`;
  return { ...b, start: move(b.start), ...(b.end ? { end: move(b.end) } : {}) };
}

/**
 * A copy's bookings and kept expenses moved by n days. It does NOT touch trip.days: the
 * plan days move separately (shiftTripDates), by the same offset, so a ride stays on the
 * day of its activity.
 */
export function moveBookingsAndExpenses(trip: Trip, n: number): Trip {
  return {
    ...trip,
    bookings: trip.bookings.map((b) => moveBookingDates(b, n)),
    expenses: trip.expenses.map((e) => ({ ...e, date: addDays(e.date, n) })),
  };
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

/**
 * Undo of deleteActivity (the card's "Xóa" toast): put the activity back at its old
 * position in its day (index clamped; the day may have changed meanwhile) and re-link the
 * expenses deleteActivity unlinked. No-op if the day is gone or the id is back already.
 */
export function restoreActivity(
  trip: Trip,
  dayId: string,
  index: number,
  activity: Activity,
  expenseIds: readonly string[],
): Trip {
  const day = trip.days.find((d) => d.id === dayId);
  if (!day || findActivity(trip, activity.id)) return trip;
  const relink = new Set(expenseIds);
  const at = Math.max(0, Math.min(index, day.activities.length));
  return touch({
    ...mapDay(trip, dayId, (d) => ({
      ...d,
      activities: [...d.activities.slice(0, at), activity, ...d.activities.slice(at)],
    })),
    expenses: trip.expenses.map((e) =>
      relink.has(e.id) && !e.activityId ? { ...e, activityId: activity.id } : e,
    ),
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

export type ExpenseInput = Omit<Expense, 'id' | 'createdAt'>;

export function addExpense(trip: Trip, input: ExpenseInput): Trip {
  if (roomFor.expenses(trip) === 0) return trip;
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
 * Undo of deleteExpense (the row's "Xóa" toast): put the expense back at its old index
 * (clamped — the list may have changed meanwhile). No-op if the id is back already.
 */
export function restoreExpense(trip: Trip, index: number, expense: Expense): Trip {
  if (trip.expenses.some((e) => e.id === expense.id)) return trip;
  // The list may have filled up again since the delete — never past the schema cap
  // (the Worker would 400 the whole trip; review PR #55). The caller says why.
  if (roomFor.expenses(trip) === 0) return trip;
  const at = Math.max(0, Math.min(index, trip.expenses.length));
  return touch({
    ...trip,
    expenses: [...trip.expenses.slice(0, at), expense, ...trip.expenses.slice(at)],
  });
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

/** Bookings stay sorted by start ("YYYY-MM-DDTHH:MM" sorts lexicographically = in time). */
const byStart = (a: Booking, b: Booking) => a.start.localeCompare(b.start);

export function addBooking(trip: Trip, input: BookingInput): Trip {
  if (roomFor.bookings(trip) === 0) return trip;
  const booking: Booking = { ...input, id: newId() };
  return touch({ ...trip, bookings: [...trip.bookings, booking].sort(byStart) });
}

/**
 * Edit a booking. An expense logged from it (bookingId link) follows (mockup
 * booking-rental-split §2) — but only when the edit changes what the entry is read from
 * (price, dates, type), and field by field: amount, date, category and spread days are
 * re-read only while the entry still holds the booking's old value (followsBooking) — a
 * field set by hand is kept; the caller's toast says what moved, with undo. An edit of the
 * title, code, place or note leaves those alone (review PR #64). Price removed: the entry
 * stays (the money may really be spent) but loses its link, still fixed. A rename carries
 * over to the entry's note while that note is still the old title.
 */
export function updateBooking(
  trip: Trip,
  bookingId: string,
  input: Partial<BookingInput>,
  /** Undo of an earlier edit: putting back a booking that had no price is not a price
   *  removal — its entries were linked before that edit, so they stay (review PR #70). */
  opts: { undo?: boolean } = {},
): Trip {
  const prev = trip.bookings.find((b) => b.id === bookingId);
  const bookings = trip.bookings
    .map((b) => (b.id === bookingId ? { ...b, ...input } : b))
    .sort(byStart);
  const booking = bookings.find((b) => b.id === bookingId);
  // One linked entry follows the booking — the first, the one linkedChange reports and
  // undo restores. A duplicate link (two offline "Ghi chi" merged) is left as it is
  // rather than moved without a toast or undo (review PR #64).
  const linkedId = trip.expenses.find((e) => e.bookingId === bookingId)?.id;
  if (!prev || !booking || !linkedId) return touch({ ...trip, bookings });
  const before = bookingExpenseFields(prev);
  const after = bookingExpenseFields(booking);
  const expenses = trip.expenses.map((e) => {
    // A removed price unlinks every entry of the booking, a duplicate too — otherwise the
    // duplicate alone would still be deleted with the booking later (review PR #64).
    // It stays a fixed cost (lib/expenseGroups): a legacy entry without the flag gets it.
    // Only when THIS edit removed the price: a booking already without one (cleared by an
    // older client that kept the link) is not unlinked by a title / note edit (review PR #70).
    if (!opts.undo && prev.cost && !booking.cost)
      return e.bookingId === bookingId ? { ...e, bookingId: undefined, fixed: e.fixed ?? true } : e;
    if (e.id !== linkedId) return e;
    // Field by field, and only while the entry still holds the booking's old value: an
    // amount / date / category / spread set by hand (a discount, the price really paid)
    // is never overwritten (review PR #64). The rename rule for the note is the same.
    const patch: Partial<Expense> = Object.fromEntries(
      (Object.keys(after) as (keyof typeof after)[])
        .filter((k) => before[k] !== after[k] && followsBooking(e, before, k))
        .map((k) => [k, after[k]]),
    );
    // The planned method follows the booking while the entry still holds the old one (#79):
    // an entry the user re-set by hand, or a booking whose method was cleared, is left alone.
    if (
      prev.payment &&
      booking.payment &&
      booking.payment !== prev.payment &&
      e.paymentMethod === prev.payment
    )
      patch.paymentMethod = booking.payment;
    if (e.note === prev.title && booking.title !== prev.title) patch.note = booking.title;
    return Object.keys(patch).length ? { ...e, ...patch } : e;
  });
  return touch({ ...trip, bookings, expenses });
}

/**
 * Delete a booking. The expenses logged from it stay — the money may really be spent —
 * unlinked but still fixed (decision #6 C); the toast offers "Xóa luôn" for them and
 * restoreBooking relinks them.
 */
export function deleteBooking(trip: Trip, bookingId: string): Trip {
  return touch({
    ...trip,
    bookings: trip.bookings.filter((b) => b.id !== bookingId),
    expenses: trip.expenses.map((e) =>
      e.bookingId === bookingId ? { ...e, bookingId: undefined, fixed: e.fixed ?? true } : e,
    ),
  });
}

/**
 * An unlinked entry linked back to its booking. The `fixed: true` that unlinking added to
 * an entry without a flag goes again (`was` = the entry before it was unlinked): such an
 * entry is fixed by its link, and without the flag its missing spread still follows the
 * booking (followsBooking). A flag the user set meanwhile (false) is kept.
 */
export function relinked(e: Expense, bookingId: string, was: Pick<Expense, 'fixed'>): Expense {
  const back = { ...e, bookingId };
  if (was.fixed === undefined && e.fixed === true) delete back.fixed;
  return back;
}

/**
 * Undo of deleteBooking (the card's "Xóa" toast): insert the booking back — the list
 * stays sorted by start, so the old index is meaningless and the sort places it — relink
 * the expenses it had (`expenses`, as they were before the delete) that are still here and
 * unlinked, and bring back those deleted meanwhile ("Xóa luôn"). Also when the booking
 * itself is back already.
 */
export function restoreBooking(trip: Trip, booking: Booking, expenses: Expense[] = []): Trip {
  // Already back (sync, another tab) — its expenses may not be: still bring those back
  // (review PR #64).
  const there = trip.bookings.some((b) => b.id === booking.id);
  if (!there && roomFor.bookings(trip) === 0) return trip; // cap — see restoreExpense
  const snap = new Map(expenses.map((e) => [e.id, e]));
  const relink = trip.expenses.some((e) => snap.has(e.id) && !e.bookingId);
  const back = expenses
    .filter((e) => !trip.expenses.some((x) => x.id === e.id))
    .slice(0, roomFor.expenses(trip));
  if (there && !back.length && !relink) return trip;
  return touch({
    ...trip,
    bookings: there ? trip.bookings : [...trip.bookings, booking].sort(byStart),
    expenses: [
      // A field edited by hand meanwhile is kept; only the link comes back — and the
      // flag deleteBooking added, so a legacy entry follows its booking again (review PR #70).
      ...trip.expenses.map((e) =>
        snap.has(e.id) && !e.bookingId ? relinked(e, booking.id, snap.get(e.id)!) : e,
      ),
      ...back,
    ],
  });
}

// ---------- Checklist (GĐ4) ----------

export function addChecklistItem(trip: Trip, text: string, group?: string, note?: string): Trip {
  if (roomFor.checklist(trip) === 0) return trip;
  return touch({
    ...trip,
    checklist: [...trip.checklist, { id: newId(), text, group, note, checked: false }],
  });
}

export function updateChecklistItem(
  trip: Trip,
  itemId: string,
  input: Partial<Omit<ChecklistItem, 'id'>>,
): Trip {
  return touch({
    ...trip,
    checklist: trip.checklist.map((c) => (c.id === itemId ? { ...c, ...input } : c)),
  });
}

export function deleteChecklistItem(trip: Trip, itemId: string): Trip {
  return touch({ ...trip, checklist: trip.checklist.filter((c) => c.id !== itemId) });
}

/** Remove several items at once — "Hoàn tác" after applying a template (UI-3). */
export function removeChecklistItems(trip: Trip, ids: ReadonlySet<string>): Trip {
  return touch({ ...trip, checklist: trip.checklist.filter((c) => !ids.has(c.id)) });
}

const itemKey = (text: string, group?: string) =>
  `${(group ?? '').trim().toLowerCase()}\u0000${text.trim().toLowerCase()}`;

/**
 * Apply a template by MERGING: items already on the list (same text + group, case-
 * insensitive) are kept with their tick; only missing items are appended, unchecked.
 * Replacing the list wholesale silently destroyed what the user had already packed.
 */
export function applyChecklistTemplate(
  trip: Trip,
  items: { text: string; group?: string; note?: string }[],
): Trip {
  const have = new Set(trip.checklist.map((c) => itemKey(c.text, c.group)));
  const added: ChecklistItem[] = [];
  const room = roomFor.checklist(trip);
  for (const i of items) {
    if (added.length >= room) break; // never past the schema cap — see roomFor
    const key = itemKey(i.text, i.group);
    if (have.has(key)) continue;
    have.add(key);
    added.push({ id: newId(), text: i.text, group: i.group, note: i.note, checked: false });
  }
  if (added.length === 0) return trip;
  return touch({ ...trip, checklist: [...trip.checklist, ...added] });
}

/** How many template items are not on the list yet (what a cap-free merge would add). */
export function missingTemplateItems(
  trip: Trip,
  items: { text: string; group?: string }[],
): number {
  const have = new Set(trip.checklist.map((c) => itemKey(c.text, c.group)));
  return new Set(items.map((i) => itemKey(i.text, i.group)).filter((k) => !have.has(k))).size;
}

/** Template payload from the current checklist: text/group/note, duplicates removed. */
export function checklistToTemplateItems(
  trip: Trip,
): { text: string; group?: string; note?: string }[] {
  const seen = new Set<string>();
  const out: { text: string; group?: string; note?: string }[] = [];
  for (const c of trip.checklist) {
    const key = itemKey(c.text, c.group);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      text: c.text,
      ...(c.group ? { group: c.group } : {}),
      ...(c.note ? { note: c.note } : {}),
    });
  }
  return out;
}

// ---------- Copy / duplicate / import (GĐ4) ----------

/**
 * Same trip content under brand-new ids (trip, days, activities, bookings, expenses,
 * checklist) and version 1 — so it syncs as a NEW trip and can never overwrite or
 * collide with the original. Expense → activity and → booking links are remapped to the
 * new ids.
 * Used by JSON import: a restored backup must come back complete (statuses, journals,
 * expenses included).
 */
export function rekeyTrip(trip: Trip): Trip {
  const actIds = new Map<string, string>();
  const bookingIds = new Map<string, string>();
  const days = trip.days.map((d) => ({
    ...d,
    id: newId(),
    activities: d.activities.map((a) => {
      const id = newId();
      actIds.set(a.id, id);
      return { ...a, id };
    }),
  }));
  return {
    ...trip,
    id: newId(),
    days,
    bookings: trip.bookings.map((b) => {
      const id = newId();
      bookingIds.set(b.id, id);
      return { ...b, id };
    }),
    expenses: trip.expenses.map((e) => {
      // The "Ghi chi" duplicate guard rides on this link — remap it too (review PR #55).
      const bookingId = e.bookingId ? bookingIds.get(e.bookingId) : undefined;
      return {
        ...e,
        id: newId(),
        activityId: e.activityId ? actIds.get(e.activityId) : undefined,
        bookingId,
        // A link to a booking that is gone (deleted before deletes kept the entry) is
        // dropped — the entry stays fixed, as it counted while linked (review PR #70).
        ...(e.bookingId && !bookingId ? { fixed: e.fixed ?? true } : {}),
      };
    }),
    checklist: trip.checklist.map((c) => ({ ...c, id: newId() })),
    version: 1,
    updatedAt: now(),
  };
}

/** "<name> (bản sao)" within the trip form's MAX_NAME_LENGTH — the base name is cut,
 * never the suffix, so the copy can still be edited and saved. */
export function copyName(name: string): string {
  const suffix = ' (bản sao)';
  return `${name
    .trim()
    .slice(0, MAX_NAME_LENGTH - suffix.length)
    .trimEnd()}${suffix}`;
}

/** Expenses logged from a booking's price ("Ghi chi") — the only ones a copy may keep. */
export function bookingLinkedExpenses(trip: Trip): Expense[] {
  const ids = new Set(trip.bookings.map((b) => b.id));
  return trip.expenses.filter((e) => e.bookingId && ids.has(e.bookingId));
}

/**
 * Reuse a trip as a new PLAN: fresh ids (via rekeyTrip), statuses back to planned,
 * journals cleared, checklist unticked. Booking codes are dropped — they belong to the
 * real reservation, not to the new plan. Expenses are dropped too, copying money already
 * spent into a new trip would corrupt its budget stats; only with keepBookingExpenses are
 * the ones logged from a booking kept, following their (copied) booking.
 */
export function duplicateTrip(
  trip: Trip,
  name?: string,
  { keepBookingExpenses = false } = {},
): Trip {
  const copy = rekeyTrip(trip);
  return {
    ...copy,
    name: name ?? copyName(trip.name),
    days: copy.days.map((d) => ({
      ...d,
      activities: d.activities.map((a) => {
        const plan: Activity = { ...a, status: 'planned' };
        delete plan.journal;
        return plan;
      }),
    })),
    bookings: copy.bookings.map((b) => {
      const plan: Booking = { ...b };
      delete plan.code;
      return plan;
    }),
    expenses: keepBookingExpenses ? bookingLinkedExpenses(copy) : [],
    checklist: copy.checklist.map((c) => ({ ...c, checked: false })),
  };
}
