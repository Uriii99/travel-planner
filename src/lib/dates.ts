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

const LOCAL_MINUTE = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Vietnam wall-clock now as "YYYY-MM-DDTHH:MM" — the format bookings are stored in. */
export function nowInVietnamLocal(now: Date = new Date()): string {
  return LOCAL_MINUTE.format(now).replace(' ', 'T');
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

/** ISO "YYYY-MM-DD" → "dd/mm/yyyy" (empty for anything else). */
export function formatDateVi(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/**
 * Typed text → ISO date, or null when it is not a real calendar date. Accepts
 * dd/mm/yyyy (also "-" or "." and a 2-digit year), ISO, and digits only — ddmmyyyy or
 * ddmmyy (issue #58: a phone's numeric keypad has no "/"). Day first, always: this app
 * is Vietnamese, so "08/09/2026" is 8 September.
 */
export function parseDateVi(text: string): string | null {
  const t = text.trim();
  let y: number, mo: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const vi =
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t) ??
    /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(t);
  if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (vi) {
    [d, mo, y] = [Number(vi[1]), Number(vi[2]), Number(vi[3])];
    if (vi[3]!.length === 2) y += 2000;
  } else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1000) return null;
  const out = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isValidDate(out) ? out : null;
}

/**
 * While typing forward, add the "/" a phone's numeric keypad does not have (issue #58):
 * "15" → "15/", "15/01" → "15/01/". A separator typed right after one we added is never
 * doubled: "/" is dropped ("15//" never happens), "-" or "." replaces it, so "15-01-2027"
 * typed in full stays as typed. ISO typed by hand still works (PR #60 review): "-" after
 * "20/26/" means those four digits were a year → "2026-" (only 19xx/20xx with xx > 12:
 * "20/12/" stays 20 December; a trip is never in 2001–2012). Deleting, editing in the
 * middle (caret not at the end) and pasting are left alone; parseDateVi reads
 * "15012027" too.
 */
export function autoSlash(prev: string, next: string, caretAtEnd: boolean): string {
  if (!caretAtEnd || next.length !== prev.length + 1 || !next.startsWith(prev)) return next;
  const typed = next.at(-1)!;
  if ('/.-'.includes(typed) && prev.endsWith('/')) {
    // Only when it cannot be a day/month: "20/26/" (month 26) is 2026, but "20/12/" is
    // 20 December followed by a habit "-" (PR #60 review).
    const year = /^(19|20)\/(\d{2})\/$/.exec(prev);
    if (typed === '-' && year && Number(year[2]) > 12) return `${year[1]}${year[2]}-`;
    return typed === '/' ? prev : prev.slice(0, -1) + typed;
  }
  // Only after a possible day (≤ 31) or month (≤ 12): "5" then "1" meant 5 January, and
  // "51/" would hide that a leading zero is needed — "51" left as is reads as not a date
  // yet (PR #60 review).
  const day = /^(\d{2})$/.exec(next);
  if (day) return Number(day[1]) >= 1 && Number(day[1]) <= 31 ? `${next}/` : next;
  const month = /^(\d{1,2})\/(\d{2})$/.exec(next);
  if (!month) return next;
  const mo = Number(month[2]);
  if (mo >= 1 && mo <= 12) return `${next}/`;
  // "20/26": no month 26 — the start of an ISO year, typed by hand → "2026".
  if (/^(19|20)$/.test(month[1]!)) return `${month[1]}${month[2]}`;
  return next;
}
