import type { Activity, Expense } from '../types/trip';

/** "07:30" → 450. Times are stored as HH:MM in Vietnam wall-clock. */
export const minutesOf = (time: string): number =>
  parseInt(time.slice(0, 2), 10) * 60 + parseInt(time.slice(3, 5), 10);

/** Minutes since Vietnam midnight for `now` — device timezone independent. */
export function vietnamMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  return minutesOf(parts);
}

/**
 * End of an activity in minutes-since-midnight, handling the cases real trips hit:
 * - no endTime → assumed one hour long;
 * - end <= start → the activity crosses midnight (22:00–01:00), so end is next-day.
 * Both currentIndex/pickNext/lateMinutes must agree on this or an overnight
 * activity reads as simultaneously late-by-a-day and never-current (review phase-3 1.4).
 */
export function endMinutesOf(activity: Activity): number {
  const start = minutesOf(activity.startTime!);
  const raw = activity.endTime ? minutesOf(activity.endTime) : start + 60;
  return raw <= start ? raw + 1440 : raw;
}

/**
 * The activity happening right now: started and not yet ended. An activity without an
 * endTime counts as in-progress for one hour. Untimed activities never qualify —
 * they can't be "now" because nobody knows when they are.
 */
export function currentIndex(activities: Activity[], nowMin: number): number {
  return activities.findIndex((a) => {
    if (!a.startTime || a.status !== 'planned') return false;
    return nowMin >= minutesOf(a.startTime) && nowMin < endMinutesOf(a);
  });
}

/**
 * Minutes a planned activity is overdue — endTime passed with no completion.
 * Positive means "trễ X phút"; zero means not late (in progress, untimed, or no end).
 */
export function lateMinutes(activity: Activity, nowMin: number): number {
  if (activity.status !== 'planned' || !activity.startTime) return 0;
  return Math.max(0, nowMin - endMinutesOf(activity));
}

/** "Trễ 45 phút" / "Trễ 2 giờ 15 phút" — hours spelled out once lateness passes 60. */
export function formatLate(minutes: number): string {
  if (minutes < 60) return `Trễ ${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `Trễ ${h} giờ ${m} phút` : `Trễ ${h} giờ`;
}

export function expensesOn(expenses: Expense[], date: string): Expense[] {
  return expenses.filter((e) => e.date === date);
}

export const sumExpenses = (expenses: Expense[]): number =>
  expenses.reduce((sum, e) => sum + e.amount, 0);

/** Status counts for the after-trip summary: done / skipped / still planned. */
export function activitySummary(activities: Activity[]): {
  done: number;
  skipped: number;
  planned: number;
} {
  return {
    done: activities.filter((a) => a.status === 'done').length,
    skipped: activities.filter((a) => a.status === 'skipped').length,
    planned: activities.filter((a) => a.status === 'planned').length,
  };
}

/**
 * Indexes of a day's activities in "Hôm nay" order: timed ones by start time, untimed
 * ("Trong ngày") after them; ties keep the plan's order (stable sort).
 */
export function todayOrder(activities: Activity[]): number[] {
  return activities
    .map((a, i) => ({ i, t: a.startTime ? minutesOf(a.startTime) : Infinity }))
    .sort((x, y) => x.t - y.t || x.i - y.i)
    .map((x) => x.i);
}

export type NextKind = 'now' | 'next' | 'anytime' | 'late';

/**
 * The one activity the "Tiếp theo" card shows (spec §5.1): what is happening now, else the
 * next timed one ahead, else an untimed one ("Trong ngày"), else the earliest overdue one
 * still not marked. Only planned activities; null when the day is finished.
 */
export function pickNext(
  activities: Activity[],
  nowMin: number,
): { index: number; kind: NextKind; minutesUntil?: number } | null {
  const order = todayOrder(activities).filter((i) => activities[i]!.status === 'planned');
  const now = order.find((i) => i === currentIndex(activities, nowMin));
  if (now !== undefined) return { index: now, kind: 'now' };
  const ahead = order.find((i) => {
    const s = activities[i]!.startTime;
    return s !== undefined && minutesOf(s) > nowMin;
  });
  if (ahead !== undefined)
    return {
      index: ahead,
      kind: 'next',
      minutesUntil: minutesOf(activities[ahead]!.startTime!) - nowMin,
    };
  const anytime = order.find((i) => !activities[i]!.startTime);
  if (anytime !== undefined) return { index: anytime, kind: 'anytime' };
  return order.length ? { index: order[0]!, kind: 'late' } : null;
}

/** "còn 25 phút" / "còn 2 giờ" / "còn 2 giờ 5 phút". */
export function formatCountdown(minutes: number): string {
  if (minutes < 60) return `còn ${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `còn ${h} giờ ${m} phút` : `còn ${h} giờ`;
}

/** First activity of the next trip day after `date` (for the "Xong ngày" line). */
export function firstOfNextDay(
  days: { date: string; activities: Activity[] }[],
  date: string,
): { date: string; activity?: Activity } | null {
  const next = days.filter((d) => d.date > date).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) return null;
  const i = todayOrder(next.activities)[0];
  return { date: next.date, activity: i === undefined ? undefined : next.activities[i] };
}

/**
 * Days an activity can be moved to ("Chuyển sang ngày…"): not the day it is on, not a day
 * already past. `number` is the day's REAL position in the trip — numbering the filtered
 * list showed "Ngày 1" for the trip's third day (issue #19).
 */
export function moveTargets(
  days: { id: string; date: string }[],
  currentDayId: string,
  today: string,
): { id: string; date: string; number: number }[] {
  return days
    .map((d, i) => ({ id: d.id, date: d.date, number: i + 1 }))
    .filter((d) => d.id !== currentDayId && d.date >= today);
}

/**
 * Insertion index for an activity moved into another day (review: "nối/chèn hợp lý"):
 * timed activities slot in start-time order; untimed ones go after the timed block.
 */
export function insertionIndex(activities: Activity[], moving: Activity): number {
  if (!moving.startTime) return activities.length;
  const t = minutesOf(moving.startTime);
  const idx = activities.findIndex((a) => a.startTime && minutesOf(a.startTime) > t);
  if (idx >= 0) return idx;
  // After the last timed activity — before the untimed tail if there is one.
  const firstUntimed = activities.findIndex((a) => !a.startTime);
  return firstUntimed >= 0 ? firstUntimed : activities.length;
}
