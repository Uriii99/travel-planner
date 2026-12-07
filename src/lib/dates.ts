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
 * is Vietnamese, so "08/09/2026" is 8 September. Only when that is no date at all, a
 * year-first yyyymmdd (19xx/20xx) is tried — what ISO typed on a keypad becomes, "/"
 * added by autoSlash after "20" included ("20/260115" → 2026-01-15, PR #60 review).
 * A day-first year before 1900 is never saved (a slip: "20/01/1015" meant 2015). It is
 * read year-first only when it is keypad ISO for sure — digits only, or every "/" added
 * by autoSlash (`slashesAreAuto`): "20/11/1225" → 2011-12-25 (PR #60 review).
 */
export function parseDateVi(text: string, slashesAreAuto = false): string | null {
  const t = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (iso) return dateOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const vi =
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t) ??
    /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(t);
  const dayFirst = vi
    ? dateOf(Number(vi[3]) + (vi[3]!.length === 2 ? 2000 : 0), Number(vi[2]), Number(vi[1]))
    : null;
  // yyyymmdd as a keypad leaves it: "20/260115", or "20/11/1225" when autoSlash took the
  // month for a day/month (2011-12-25 — PR #60 review).
  const ymd = /^(19|20)\/?(\d{2})\/?(\d{2})(\d{2})$/.exec(t);
  const yearFirst = ymd ? dateOf(Number(ymd[1]! + ymd[2]!), Number(ymd[3]), Number(ymd[4])) : null;
  if (dayFirst && Number(dayFirst.slice(0, 4)) >= 1900) return dayFirst;
  // Shaped dd/mm/yyyy but no usable date that way (year before 1900, or before 1000 —
  // "20/12/0215" meant 2015): keypad ISO only if no separator in it was typed by the
  // user — else red, never another date (PR #60 review).
  if (vi) return slashesAreAuto || /^\d+$/.test(t) ? yearFirst : null;
  return yearFirst;
}

/** y, m, d → ISO "YYYY-MM-DD", or null when that day does not exist. */
function dateOf(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1000) return null;
  const out = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isValidDate(out) ? out : null;
}

/**
 * While typing forward, add the "/" a phone's numeric keypad does not have (issue #58):
 * "15" → "15/", "15/01" → "15/01/". A separator typed right after one we added is never
 * doubled: "/" is dropped ("15//" never happens), "-" or "." replaces it, so "15-01-2027"
 * typed in full stays as typed. ISO typed by hand still works (PR #60 review): no "/"
 * after "20/26" (no month 26), and the "-" typed next makes those four digits the year
 * → "2026-" ("20/12/" + "-" → "2012-" too) — only then, so a mistyped month is never
 * silently rewritten ("20/13" stays on screen, red). Deleting, editing in the middle (caret not at the end) and pasting are
 * left alone; parseDateVi reads "15012027" and keypad ISO "20/260115" too.
 */
export function autoSlash(prev: string, next: string, caretAtEnd: boolean): string {
  if (!caretAtEnd || next.length !== prev.length + 1 || !next.startsWith(prev)) return next;
  const typed = next.at(-1)!;
  // "-" right after FOUR digits ("20/12/" — both slashes ours) can only be ISO: someone
  // typing dd-mm-yyyy put the "-" after the day already ("20-"). So "2012-", like "2026-"
  // from "20/26" (no month 26, no 2nd slash) — PR #60 review.
  const year = /^(19|20)\/(\d{2})\/?$/.exec(prev);
  if (typed === '-' && year && (prev.endsWith('/') || Number(year[2]) > 12))
    return `${year[1]}${year[2]}-`;
  if ('/.-'.includes(typed) && prev.endsWith('/'))
    return typed === '/' ? prev : prev.slice(0, -1) + typed;
  // Only after a possible day (≤ 31) or month (≤ 12): "5" then "1" meant 5 January, and
  // "51/" would hide that a leading zero is needed — "51" left as is reads as not a date
  // yet (PR #60 review).
  const day = /^(\d{2})$/.exec(next);
  if (day) return Number(day[1]) >= 1 && Number(day[1]) <= 31 ? `${next}/` : next;
  const month = /^(\d{1,2})\/(\d{2})$/.exec(next);
  if (!month) return next;
  const mo = Number(month[2]);
  return mo >= 1 && mo <= 12 ? `${next}/` : next;
}
