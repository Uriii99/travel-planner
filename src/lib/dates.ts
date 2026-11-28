const TZ = 'Asia/Ho_Chi_Minh';
const DAY_MS = 86_400_000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toUtc(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidDate(date: string): boolean {
  return ISO_DATE.test(date) && fromUtc(toUtc(date)) === date;
}

export function addDays(date: string, n: number): string {
  return fromUtc(toUtc(date) + n * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Every date from start to end inclusive (YYYY-MM-DD). */
export function datesInRange(start: string, end: string): string[] {
  const count = daysBetween(start, end) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, i) => addDays(start, i));
}

/** Today's date in Vietnam, regardless of the device timezone. */
export function todayInVietnam(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(now);
}

/** "18/12" */
export function formatDayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** "18/12 – 20/12/2026" or "28/12/2026 – 02/01/2027" */
export function formatDateRange(start: string, end: string): string {
  const year = (d: string) => d.slice(0, 4);
  const left =
    year(start) === year(end) ? formatDayMonth(start) : `${formatDayMonth(start)}/${year(start)}`;
  return `${left} – ${formatDayMonth(end)}/${year(end)}`;
}

const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

export function weekdayVi(date: string): string {
  return WEEKDAYS[new Date(toUtc(date)).getUTCDay()]!;
}

/** "07:30", "07:30–09:00" or "" */
export function formatTimeRange(start?: string, end?: string): string {
  if (start && end) return `${start}–${end}`;
  return start ?? (end ? `–${end}` : '');
}
