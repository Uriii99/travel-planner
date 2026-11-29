import { isValidDate } from '../dates';
import { fold } from './text';

export type ParsedDay =
  { date: string; yearGuessed: boolean } | { dayNumber: number } | { error: true } | null; // empty cell

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Excel serial day (1900 system, with its fake 29/02/1900) → YYYY-MM-DD. */
export function excelSerialToDate(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2_958_465) return null;
  const ms = Math.round((Math.floor(serial) - 25569) * 86_400_000); // 25569 = 1970-01-01
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/**
 * A day as written in Vietnamese itineraries. `year` fills in a missing year (the
 * result is flagged so the preview can say so).
 *   2026-03-10 · 10/03/2026 · 10-3-26 · 10.3 · 10/3 · "Thứ 2, 10/3" · "10 tháng 3"
 *   Ngày 2 · Day 2 · N2 · D2  → dayNumber
 *   Excel serial (when `allowSerial`, i.e. it came from a date-typed column)
 */
export function parseDay(raw: string, year: number, allowSerial = false): ParsedDay {
  const s = raw.trim();
  if (!s) return null;
  const f = fold(s);

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(f);
  if (m) {
    const v = iso(+m[1]!, +m[2]!, +m[3]!);
    return isValidDate(v) ? { date: v, yearGuessed: false } : { error: true };
  }

  // "Ngày 2" is a day number — but "Ngày 15/3" / "ngày 5 tháng 3" are dates.
  m = /^(?:ngay|day|n|d)\s*(?:thu\s*)?(\d{1,2})\b(?!\s*[/.-]\s*\d)(?!\s*thang)/.exec(f);
  if (m && +m[1]! >= 1) return { dayNumber: +m[1]! };

  if (allowSerial && /^\d{4,6}(\.\d+)?$/.test(f)) {
    const v = excelSerialToDate(Number(f));
    return v ? { date: v, yearGuessed: false } : { error: true };
  }

  m = /(\d{1,2})\s*thang\s*(\d{1,2})(?:\s*(?:nam\s*)?(\d{4}))?/.exec(f);
  if (!m) m = /(?:^|[^\d])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?(?!\d)/.exec(f);
  if (m) {
    const d = +m[1]!;
    const mo = +m[2]!;
    const yy = m[3] ? +m[3] : undefined;
    const y = yy === undefined ? year : yy < 100 ? 2000 + yy : yy;
    const v = iso(y, mo, d);
    return isValidDate(v) ? { date: v, yearGuessed: yy === undefined } : { error: true };
  }
  return { error: true };
}

/** Weekday-only headings ("Thứ 7", "Chủ nhật") carry no date: callers number them. */
export const isWeekdayOnly = (raw: string): boolean =>
  /^(thu\s*(hai|ba|tu|nam|sau|bay|[2-7])|chu nhat|cn)\b[\s:,.-]*$/.test(fold(raw));
