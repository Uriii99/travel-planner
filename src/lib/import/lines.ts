import { isWeekdayOnly, parseDay } from './dates';
import { makeRow, readCost, withLinks } from './rows';
import { clean, fold, stripBullet } from './text';
import { parseTimes } from './times';
import { IMPORT_LIMITS, type ImportRow, type RowWarning } from './types';

/** Money at the end of a line: "… (150k)", "… - 1tr2", "… 150.000đ". */
const TRAILING_MONEY =
  /[\s([\-–—:,]+(\d[\d.,]*\s*(?:k|tr|triệu|trieu|m|nghìn|ngàn|nghin|ngan|đ|vnđ|vnd)\d{0,3}(?![\p{L}\d])\.?|\d{1,3}(?:[.,]\d{3})+\s*(?:đ|vnđ|vnd)?)\)?\s*$/iu;

const DATE_TOKEN = /\(?(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?)\)?/;
const trimSeps = (s: string) => clean(s.replace(/^[\s:.\-–—()]+|[\s:.\-–—()]+$/g, ''));

type Heading = { date?: string; dayNumber?: number; yearGuessed?: boolean; title: string };

/**
 * "Ngày 1", "Day 2: Đà Lạt", "N3 –", "Ngày 1 – 10/3: Đà Lạt", "Thứ 2 (10/3)",
 * "10/3 – Hội An", "Ngày 15/3", "Thứ 7". A line with a leading time is never a heading.
 */
function dayHeading(line: string, year: number): Heading | null {
  if (parseTimes(line).start) return null;
  const f = fold(line);
  // fold() may collapse spaces, so slice the original by the same tail length only
  // when lengths agree; `line` is already clean()ed, so they do.
  const tail = (n: number) => line.slice(line.length - n);
  const withDate = (rest: string, base: Omit<Heading, 'title'>): Heading => {
    const tok = DATE_TOKEN.exec(rest);
    const d = tok ? parseDay(tok[1]!, year) : null;
    if (tok && d && 'date' in d)
      return {
        ...base,
        date: d.date,
        yearGuessed: d.yearGuessed,
        title: trimSeps(rest.replace(tok[0], '')),
      };
    return { ...base, title: trimSeps(rest) };
  };

  const n = /^(?:ngay|day|n|d)\s*(?:thu\s*)?(\d{1,2})\b(?!\s*[/.-]\s*\d)(?!\s*thang)(.*)$/.exec(f);
  if (n) return withDate(tail(n[2]!.length), { dayNumber: +n[1]! });
  if (isWeekdayOnly(line)) return { title: clean(line) };

  // Starts with a date, optionally after "Ngày" and/or a weekday.
  const dm =
    /^(?:ngay\s*)?(?:(?:thu\s*\w+|chu nhat|cn)[\s,]*)?\(?(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?)\)?(.*)$/.exec(
      f,
    );
  if (dm) {
    const d = parseDay(dm[1]!, year);
    if (d && 'date' in d)
      return { date: d.date, yearGuessed: d.yearGuessed, title: trimSeps(tail(dm[2]!.length)) };
  }
  return null;
}

/**
 * Free text (Word paragraphs, .txt, pasted notes, OCR) → rows. A day heading opens a
 * new day; a line with a leading time (or range) becomes a timed activity; any other
 * line becomes an untimed activity — except continuation lines ("+ …" sub-bullets,
 * indented lines, "(…)", "Ghi chú: …") which are appended to the previous activity's
 * note. Lower-case starts are NOT continuations: "- tham quan chợ" is an activity.
 */
export function linesToRows(lines: string[], year: number): ImportRow[] {
  const out: ImportRow[] = [];
  let day: { date?: string; dayNumber?: number; yearGuessed?: boolean } = {};
  let headings = 0;
  let beforeFirstHeading = 0; // rows created before any day heading

  for (const rawLine of lines) {
    if (out.length >= IMPORT_LIMITS.rows) break;
    const raw = rawLine.normalize('NFC');
    const line = clean(stripBullet(raw));
    if (!line) continue;

    const h = dayHeading(line, year);
    if (h) {
      headings++;
      day = {
        date: h.date,
        dayNumber: h.date ? undefined : (h.dayNumber ?? headings),
        yearGuessed: h.yearGuessed ?? false,
      };
      continue;
    }

    const prev = out.at(-1);
    const t = parseTimes(line);
    const noteMatch = /^(ghi chu|luu y|note)\s*:\s*/.exec(fold(line));
    // A line that is only a link ("https://maps.app.goo.gl/…" pasted under an activity)
    // belongs to the activity above; withLinks() then moves it from the note to the link.
    const onlyLink = /^(?:(?:bản đồ|ban do|maps?|link|google maps)\s*:\s*)?https?:\/\/\S+$/i.test(
      line,
    );
    const continuation =
      !t.start &&
      prev &&
      (noteMatch ||
        onlyLink ||
        line.startsWith('(') ||
        /^(?:\s{2,}|\t)\S|^\s*(?:\+|→|=>)\s/.test(raw));
    if (continuation) {
      const text = noteMatch ? clean(line.slice(noteMatch[0].length)) : line;
      prev.note = prev.note ? `${prev.note}\n${text}` : text;
      continue;
    }

    const warnings: RowWarning[] = [];
    let title = t.start ? t.rest : line;
    let cost: number | undefined;
    const money = TRAILING_MONEY.exec(title);
    if (money) {
      const c = readCost(money[1]!);
      if (c.cost !== undefined) {
        cost = c.cost;
        title = title.slice(0, money.index).trim();
      }
    }
    if (!title) continue;
    if (day.yearGuessed) warnings.push('year-guessed');
    if (headings === 0) beforeFirstHeading++;
    out.push(
      makeRow({
        date: day.date,
        dayNumber: day.date ? undefined : day.dayNumber,
        startTime: t.start,
        endTime: t.end,
        title,
        cost,
        warnings,
      }),
    );
  }

  if (headings === 0) {
    // No heading at all: the text is a single day's plan.
    for (const r of out) r.dayNumber = 1;
  } else {
    // Text above the first heading ("Lịch trình Đà Lạt 3N2Đ") is usually a title, not an
    // activity: keep it visible in the preview, unticked, with no day.
    for (const r of out.slice(0, beforeFirstHeading)) {
      r.include = false;
      r.warnings = [...r.warnings, 'no-date'];
    }
  }
  // Links appended to notes above (continuation lines) → the activity's link / place.
  return out.map(withLinks);
}
