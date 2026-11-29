import { foldKeep } from './text';

const pad = (n: number) => String(n).padStart(2, '0');

export type ParsedTimes = { start?: string; end?: string; error?: true; rest: string };

/**
 * One clock time at the start of `s` ("08:00", "8h", "8h30", "8g30", "8:30 chiều",
 * "8pm"). Returns the HH:MM and the remaining text, or null.
 */
function takeTime(s: string): { time: string; rest: string } | null {
  const f = foldKeep(s);
  if (f.length !== s.length) return null; // not NFC: positions would not line up
  const m =
    /^~?\s*(\d{1,2})\s*(?::|h|gio|g)\s*(\d{2})?(?:\s*(?:p|phut))?\s*(sang|trua|chieu|toi|dem|khuya|am|pm|sa|ch)?\b/.exec(
      f,
    ) ?? /^~?\s*(\d{1,2})\s*(am|pm)\b/.exec(f);
  if (!m) return null;
  let h = +m[1]!;
  const min = m[2] && /^\d{2}$/.test(m[2]) ? +m[2] : 0;
  const part = (m[3] ?? (m[2] && !/^\d/.test(m[2]) ? m[2] : '')) || '';
  if (/^(chieu|toi|pm|ch)$/.test(part) && h < 12) h += 12;
  // "1h trưa" = 13:00; "11h trưa" / "12h trưa" stay as written.
  if (part === 'trua' && h >= 1 && h <= 5) h += 12;
  // "11h đêm" = 23:00, "12h đêm/khuya" = 00:00, "2h đêm" = 02:00.
  if (/^(dem|khuya)$/.test(part) && h >= 9 && h < 12) h += 12;
  if (/^(sang|am|sa|dem|khuya)$/.test(part) && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  // foldKeep() keeps positions, so the match length maps back onto `s`.
  return { time: `${pad(h)}:${pad(min)}`, rest: s.slice(m[0].length) };
}

/**
 * Leading time or time range of an itinerary cell/line:
 *   "08:00", "8h-9h30", "08:00 – 09:30", "8h đến 10h", "14h~16h". The rest is returned
 * (trimmed of separators) so a line parser can use it as the activity title.
 * With `cellOnly`, a non-empty cell that holds no time is an error.
 */
export function parseTimes(raw: string, cellOnly = false): ParsedTimes {
  const s = raw.normalize('NFC').trim();
  if (!s) return { rest: '' };
  const first = takeTime(s);
  if (!first) return cellOnly ? { error: true, rest: s } : { rest: s };
  let rest = first.rest;
  let end: string | undefined;
  const sep = /^\s*(?:-|–|—|~|đến|den|to|>)\s*/i.exec(rest);
  if (sep) {
    const second = takeTime(rest.slice(sep[0].length));
    if (second) {
      end = second.time;
      rest = second.rest;
      // "2:30 chiều - 4h": the end inherits the afternoon when it would otherwise
      // end before it starts (same half of the day).
      const [sh, sm] = first.time.split(':').map(Number) as [number, number];
      const [eh, em] = end.split(':').map(Number) as [number, number];
      if (eh * 60 + em < sh * 60 + sm && eh < 12 && (eh + 12) * 60 + em > sh * 60 + sm)
        end = `${String(eh + 12).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
    }
  }
  rest = rest.replace(/^[\s:,.\-–—|)]+/, '').trim();
  if (cellOnly && rest) return { start: first.time, end, rest };
  return { start: first.time, end, rest };
}

/** Excel time fraction (0.375 = 09:00), or datetime serial's fractional part. */
export function excelFractionToTime(v: number): string | null {
  if (!Number.isFinite(v) || v < 0) return null;
  const mins = Math.round((v - Math.floor(v)) * 1440) % 1440;
  return `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
}
