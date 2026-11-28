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
 * The activity happening right now: started and not yet ended. An activity without an
 * endTime counts as in-progress for one hour. Untimed activities never qualify —
 * they can't be "now" because nobody knows when they are.
 */
export function currentIndex(activities: Activity[], nowMin: number): number {
  return activities.findIndex((a) => {
    if (!a.startTime || a.status !== 'planned') return false;
    const start = minutesOf(a.startTime);
    const end = a.endTime ? minutesOf(a.endTime) : start + 60;
    return nowMin >= start && nowMin < end;
  });
}

/**
 * The next planned activity still ahead of us: not done/skipped, and either untimed
 * (still waiting) or not yet finished. In-progress activities come first.
 */
export function upcomingIndexes(activities: Activity[], nowMin: number): number[] {
  return activities
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => {
      if (a.status !== 'planned') return false;
      if (!a.startTime) return true;
      const end = a.endTime ? minutesOf(a.endTime) : minutesOf(a.startTime) + 60;
      return nowMin < end;
    })
    .map(({ i }) => i);
}

/**
 * Minutes a planned activity is overdue — endTime passed with no completion.
 * Positive means "trễ X phút"; zero means not late (in progress, untimed, or no end).
 */
export function lateMinutes(activity: Activity, nowMin: number): number {
  if (activity.status !== 'planned' || !activity.endTime) return 0;
  return Math.max(0, nowMin - minutesOf(activity.endTime));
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
