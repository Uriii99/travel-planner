import { createTrip, newId, updateTripInfo } from '../../store/tripOps';
import { LIMITS } from '../../types/limits';
import type { Activity, Trip } from '../../types/trip';
import { tripSchema } from '../../types/tripSchema';
import { addDays, daysBetween } from '../dates';
import { insertionIndex } from '../todayLogic';
import { MAX_TRIP_DAYS, validateTripInput } from '../tripValidation';
import { fold } from './text';
import type { ImportRow, RowWarning } from './types';

export type ImportTarget =
  /** A new trip; `startDate` anchors "Ngày N" rows when the data has no real dates. */
  | { kind: 'new'; name: string; startDate: string }
  /** Merge into an existing trip; `extend` widens its dates to fit rows outside them. */
  | { kind: 'existing'; trip: Trip; extend: boolean };

/** The calendar date a row lands on for a given trip start (undefined = unknown). */
export const rowDate = (r: ImportRow, startDate: string): string | undefined =>
  r.date ?? (r.dayNumber ? addDays(startDate, r.dayNumber - 1) : undefined);

/**
 * Dates written without a year were given the trip's year. A plan that crosses New
 * Year (28/12 → 2/1) would then go backwards: bump such dates by one year, in order.
 * Returns new rows (input untouched).
 */
export function fixYearRollover(rows: ImportRow[]): ImportRow[] {
  let prev: string | undefined;
  return rows.map((r) => {
    if (!r.date) return r;
    let date = r.date;
    if (prev && r.warnings.includes('year-guessed') && daysBetween(prev, date) < -180) {
      date = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
    }
    prev = date;
    return date === r.date ? r : { ...r, date };
  });
}

/** Date range a new trip needs for these rows (explicit dates win over day numbers). */
export function inferRange(
  rows: ImportRow[],
  fallbackStart: string,
): { startDate: string; endDate: string } {
  const dates = rows.flatMap((r) => (r.date ? [r.date] : [])).sort();
  const startDate = dates[0] ?? fallbackStart;
  const maxDay = Math.max(1, ...rows.map((r) => r.dayNumber ?? 1));
  const lastByNumber = addDays(startDate, maxDay - 1);
  const endDate = [dates.at(-1) ?? startDate, lastByNumber].sort().at(-1)!;
  return { startDate, endDate };
}

const dupKey = (date: string, a: { title: string; startTime?: string }) =>
  `${date}|${a.startTime ?? ''}|${fold(a.title)}`;

/**
 * Preview warnings that depend on the target: out of the trip's dates (when not
 * extending) and duplicates of activities already in the trip. Duplicates start
 * unticked. Pure: returns new rows.
 */
export function annotateForTarget(rows: ImportRow[], target: ImportTarget): ImportRow[] {
  const trip = target.kind === 'existing' ? target.trip : undefined;
  const start = trip ? trip.startDate : target.kind === 'new' ? target.startDate : '';
  const existing = new Set(
    trip?.days.flatMap((d) => d.activities.map((a) => dupKey(d.date, a))) ?? [],
  );
  return rows.map((r) => {
    const warnings: RowWarning[] = r.warnings.filter(
      (w) => w !== 'out-of-range' && w !== 'duplicate',
    );
    const date = rowDate(r, start);
    let include = r.include;
    if (trip && date && !(target.kind === 'existing' && target.extend)) {
      if (date < trip.startDate || date > trip.endDate) warnings.push('out-of-range');
    }
    if (date && existing.has(dupKey(date, r))) {
      warnings.push('duplicate');
      if (!r.warnings.includes('duplicate')) include = false;
    }
    return { ...r, warnings, include };
  });
}

export type ApplyResult =
  { ok: true; trip: Trip; added: number; skipped: number } | { ok: false; error: string };

const BLOCKING: RowWarning[] = ['no-date', 'bad-date', 'out-of-range'];

/** A row the apply step can actually place (ticked, with a usable date). */
export const isPlaceable = (r: ImportRow) =>
  r.include && r.title.trim() !== '' && !r.warnings.some((w) => BLOCKING.includes(w));

function toActivity(r: ImportRow): Activity {
  const noteParts = [r.note, r.placeText && !r.place ? `Địa điểm: ${r.placeText}` : undefined];
  const note = noteParts.filter(Boolean).join('\n').slice(0, 5000) || undefined;
  return {
    id: newId(),
    title: r.title.trim().slice(0, 500),
    startTime: r.startTime,
    endTime: r.startTime ? r.endTime : undefined,
    place: r.place,
    category: r.category,
    plannedCost: r.cost,
    status: 'planned',
    note,
  };
}

/**
 * Turn the ticked preview rows into a trip edit — a NEW trip, or the EXISTING trip
 * with activities added (timed ones slotted in time order, untimed appended). Never
 * touches activities that were already there. The result is checked with the same
 * rules as every other save (tripSchema = the Worker's schema, ≤ 60 days, ≤ 200 per
 * day); if it would not pass, nothing is written and the reason is returned.
 */
export function applyImport(rows: ImportRow[], target: ImportTarget): ApplyResult {
  const picked = fixYearRollover(rows).filter(isPlaceable);
  if (picked.length === 0) return { ok: false, error: 'Chưa chọn dòng nào hợp lệ để nhập.' };

  let trip: Trip;
  let start: string;
  if (target.kind === 'new') {
    const range = inferRange(picked, target.startDate);
    if (daysBetween(range.startDate, range.endDate) + 1 > MAX_TRIP_DAYS)
      return { ok: false, error: `Dữ liệu trải dài quá ${MAX_TRIP_DAYS} ngày — bỏ bớt dòng.` };
    trip = createTrip({ name: target.name, ...range });
    start = range.startDate;
  } else {
    trip = target.trip;
    start = trip.startDate;
    if (target.extend) {
      const dates = picked.flatMap((r) => rowDate(r, start) ?? []).sort();
      const startDate = [trip.startDate, dates[0] ?? trip.startDate].sort()[0]!;
      const endDate = [trip.endDate, dates.at(-1) ?? trip.endDate].sort().at(-1)!;
      if (startDate !== trip.startDate || endDate !== trip.endDate) {
        if (daysBetween(startDate, endDate) + 1 > MAX_TRIP_DAYS)
          return { ok: false, error: `Nới ngày sẽ vượt ${MAX_TRIP_DAYS} ngày — bỏ bớt dòng.` };
        // Keep-by-date: existing days keep their activities; new dates get empty days.
        trip = updateTripInfo(trip, { ...trip, startDate, endDate });
      }
    }
  }

  const seen = new Set(trip.days.flatMap((d) => d.activities.map((a) => dupKey(d.date, a))));
  const byDate = new Map(trip.days.map((d) => [d.date, [...d.activities]]));
  let added = 0;
  let skipped = 0;
  for (const r of picked) {
    const date = rowDate(r, start);
    const list = date ? byDate.get(date) : undefined;
    const key = date ? dupKey(date, r) : '';
    if (!list || seen.has(key) || list.length >= LIMITS.activitiesPerDay) {
      skipped++;
      continue;
    }
    const act = toActivity(r);
    list.splice(insertionIndex(list, act), 0, act);
    seen.add(key);
    added++;
  }

  const result: Trip = {
    ...trip,
    days: trip.days.map((d) => ({ ...d, activities: byDate.get(d.date) ?? d.activities })),
    updatedAt: new Date().toISOString(),
  };
  const invalid = validateTripInput(result);
  if (invalid) return { ok: false, error: invalid };
  const parsed = tripSchema.safeParse(result);
  if (!parsed.success)
    return { ok: false, error: 'Dữ liệu nhập chưa hợp lệ — kiểm tra lại các dòng.' };
  return { ok: true, trip: result, added, skipped };
}
