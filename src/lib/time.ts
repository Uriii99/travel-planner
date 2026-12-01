/**
 * 24-hour time helpers for TimeInput (issue #5). The app stores times as "HH:MM" Vietnam
 * wall-clock; there is no AM/PM anywhere — a 6:30 AM / PM mix-up on a ride to the airport
 * is a missed flight, the costliest input error in the app.
 */

export const pad2 = (n: number) => String(n).padStart(2, '0');

/** "HH:MM" from hour + minute (caller guarantees 0–23 / 0–59). */
export const formatTime = (h: number, m: number) => `${pad2(h)}:${pad2(m)}`;

/** { h, m } of a stored "HH:MM", or null when it is not one. */
export function splitTime(value: string): { h: number; m: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m ? { h: Number(m[1]), m: Number(m[2]) } : null;
}

/**
 * Live mask while typing (keyboard path): digits only, at most 4, shown as "HH:MM".
 * A first digit 3–9 can only be a one-digit hour, so it becomes "0X:" ("9" → "09:").
 * A keystroke that would make the hour > 23 or the minute > 59 is refused: the previous
 * text is returned unchanged ("25" stays "2", "18:7" stays "18:").
 */
export function maskTime(prev: string, next: string, atEnd = true): string {
  // Editing in the MIDDLE (caret not at the end): re-masking would slide the digits —
  // deleting the "8" of "18:30" gave "13:0" (review PR #26). Keep the text as typed
  // (digits and ":" only); leaving the field checks it like any other input.
  if (!atEnd) return next.replace(/[^\d:]/g, '').slice(0, 5);
  let d = next.replace(/\D/g, '');
  if (d.length > 0 && Number(d[0]) > 2) d = `0${d}`;
  d = d.slice(0, 4);
  if (d.length >= 2 && Number(d.slice(0, 2)) > 23) return prev;
  if (d.length >= 3 && Number(d[2]) > 5) return prev;
  if (d.length <= 1) return d;
  if (d.length === 2) {
    // Keep "18" while deleting back from "18:", show "18:" when moving forward.
    return next.endsWith(':') || prev.length <= 2 ? `${d}:` : d;
  }
  return `${d.slice(0, 2)}:${d.slice(2)}`;
}

/**
 * Typed text → "HH:MM", '' for empty, or null when it is not a time. Accepts what people
 * type in Vietnam: "18:30", "1830", "830", "8", "8h", "8h30", "18.30".
 */
export function parseTime(raw: string): string | '' | null {
  const s = raw.trim().toLowerCase();
  if (!s) return '';
  // Minutes, when given, need both digits: "18:3" is unfinished — 18:03 or 18:30? We do
  // not guess on a field whose mistakes cost flights; the field turns red instead.
  const hm = /^(\d{1,2})\s*[:h.]\s*(\d{2})?$/.exec(s);
  let h: number;
  let m: number;
  if (hm) {
    h = Number(hm[1]);
    m = hm[2] === undefined ? 0 : Number(hm[2]);
  } else if (/^\d{1,4}$/.test(s)) {
    if (s.length <= 2) {
      h = Number(s);
      m = 0;
    } else {
      h = Number(s.slice(0, s.length - 2));
      m = Number(s.slice(-2));
    }
  } else {
    return null;
  }
  if (h > 23 || m > 59) return null;
  return formatTime(h, m);
}

/** Index of the drum row closest to the centre for a scroll offset (rows `rowPx` tall). */
export function nearestIndex(scrollTop: number, rowPx: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.round(scrollTop / rowPx)));
}

/** "YYYY-MM-DDTHH:MM" from a date and a time; '' when the date is missing. */
export function joinDateTime(date: string, time: string): string {
  if (!date) return '';
  return `${date}T${time || '00:00'}`;
}
