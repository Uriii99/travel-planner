import { LIMITS } from '../../types/limits';
import { parseVnd } from '../money';
import { categoryFromName, guessCategory } from './category';
import { detectDayOrder, parseDay, type DayOrder } from './dates';
import { isMapsLink, pickLink, placeFromLink, takeUrls } from './links';
import { readPaid, readPayment } from './payment';
import { cap, clean, cleanLines, fold } from './text';
import { excelFractionToTime, parseTimes } from './times';
import { IMPORT_LIMITS, type ColumnMapping, type ImportRow, type RowWarning } from './types';

/** Text caps = tripSchema limits, so a preview row can always be saved. */
export const TEXT_CAPS = { title: 500, note: 5000, place: 500, link: 2000 } as const;
export const MAX_COST = 1e12;

let seq = 0;
export const rowKey = () => `r${++seq}`;

/** Fields every row builder fills the same way. */
export function makeRow(
  r: Omit<ImportRow, 'key' | 'include' | 'warnings' | 'category'> & {
    warnings?: RowWarning[];
    categoryText?: string;
    include?: boolean;
  },
): ImportRow {
  const warnings = new Set(r.warnings ?? []);
  const title = cap(clean(r.title), TEXT_CAPS.title);
  const note = r.note ? cap(r.note.trim(), TEXT_CAPS.note) : undefined;
  const placeText = r.placeText ? cap(clean(r.placeText), TEXT_CAPS.place) : undefined;
  if (title.cut || note?.cut || placeText?.cut) warnings.add('truncated');
  const category =
    (r.categoryText && categoryFromName(r.categoryText)) ||
    // Title + place only: notes are noise for this ("checkin bức tường…", "mua cho X").
    guessCategory(title.value, placeText?.value);
  return withLinks({
    key: rowKey(),
    include: r.include ?? true,
    date: r.date,
    dayNumber: r.dayNumber,
    startTime: r.startTime,
    endTime: r.startTime ? r.endTime : undefined,
    title: title.value,
    placeText: placeText?.value || undefined,
    note: note?.value || undefined,
    cost: r.cost,
    link: r.link,
    paid: r.paid,
    payment: r.payment,
    category,
    warnings: [...warnings],
  });
}

/**
 * Links anywhere in a row — the link column, "Vị trí", the name, the note, a hyperlink
 * the xlsx reader appended to a cell — become ONE activity link, a Google Maps link
 * first. When that maps link carries coordinates the row gets a real Place (on the map
 * straight away); a short maps.app.goo.gl link is kept as the link and can be resolved in
 * the preview. URLs leave the name/place text; in the note only the maps links and the
 * chosen link are removed. Only http(s) survives (`cleanUrl`). Idempotent.
 */
export function withLinks(r: ImportRow): ImportRow {
  const linkField = takeUrls(r.link);
  const place = takeUrls(r.placeText);
  const title = takeUrls(r.title);
  const noteUrls = takeUrls(r.note).urls;
  const link = pickLink([...linkField.urls, ...place.urls, ...title.urls, ...noteUrls]);
  const note = takeUrls(r.note, (u) => u === link || isMapsLink(u)).rest;
  const warnings = new Set(r.warnings);
  // A link column holding something that is not an http(s) URL (javascript:, data:…).
  if (r.link?.trim() && !linkField.urls.length) warnings.add('bad-link');
  const placeText = clean(place.rest);
  const titleText = clean(title.rest);
  const placeObj = r.place ?? placeFromLink(link, placeText, titleText);
  return {
    ...r,
    title: titleText || placeText || placeObj?.name || r.title,
    placeText: placeText || undefined,
    place: placeObj,
    note: note || undefined,
    link,
    warnings: [...warnings],
  };
}

/** Money cell → integer VND, or a warning when there is text we do not understand. */
export function readCost(raw: string): { cost?: number; warning?: RowWarning } {
  const s = raw.trim();
  if (!s || /^(-|—|0|0\.0+|free|mien phi|miễn phí|không|khong)$/i.test(s)) return {};
  // Google Sheets / some CSV exports write plain numbers as "3460000.0": a decimal
  // point after ≥ 4 digits is a fraction, not Vietnamese thousands grouping.
  if (/^\d{4,}\.\d{1,2}$/.test(s)) {
    const v = Math.round(Number(s));
    return v > MAX_COST ? { warning: 'bad-cost' } : { cost: v };
  }
  const v = parseVnd(s);
  if (v === null || v > MAX_COST) return { warning: 'bad-cost' };
  return { cost: v };
}

/** Time cell: "08:00", "8h-9h30", or an Excel fraction ("0.375") from a time-typed cell. */
function readTimeCell(raw: string): { start?: string; end?: string; warning?: RowWarning } {
  const s = raw.trim();
  if (!s) return {};
  if (/^0?\.\d+$/.test(s)) {
    const t = excelFractionToTime(Number(s));
    return t ? { start: t } : { warning: 'bad-time' };
  }
  const t = parseTimes(s, true);
  if (t.error || !t.start) return { warning: 'bad-time' };
  return { start: t.start, end: t.end };
}

/**
 * A cell that holds a date, optionally with a time: "2026-01-16 07:30" (what the xlsx
 * reader writes for date-time cells), "2026-01-16", "16/01/2026 07:30", "16/1 8h".
 * Returns null when the cell does not START with a date (then it is a plain time).
 */
export function readDateTime(
  raw: string,
  year: number,
  order: DayOrder = 'dmy',
): { date: string; time?: string; yearGuessed: boolean } | null {
  const s = raw.trim();
  const m = /^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}(?:[/.-](\d{2,4}))?)(?:[ T]+(.+))?$/.exec(
    s,
  );
  if (!m) return null;
  const hasYear = /^\d{4}-/.test(m[1]!) || m[2] !== undefined;
  const rest = (m[3] ?? '').trim();
  // In a time column "10.12" is far more likely 10:12 than 10 December: only a value
  // with a full year, or followed by a time, counts as a date here.
  if (!hasYear && !rest) return null;
  const d = parseDay(m[1]!, year, false, order);
  if (!d || !('date' in d)) return null;
  const time = rest ? parseTimes(rest.replace(/^(\d{1,2}:\d{2}):\d{2}$/, '$1')).start : undefined;
  return { date: d.date, time, yearGuessed: d.yearGuessed };
}

/** "Tổng", "Tổng cộng", "Tổng chi phí", "Tổng theo tháng", "Total", "Cộng"… */
const TOTAL_RE =
  /^(tong( cong| chi| chi phi| tien| so tien| theo .*| ca .*| ket)?|cong( don)?|total|sum|grand total|subtotal)\b/;

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Table → rows, written against real travel sheets:
 * - the day cell is filled only on a block's first row → later rows inherit it, and a
 *   date inside the time cell ("2026-01-16 07:30") wins over a sparse date column;
 * - a gap of ≥ 2 empty rows ends a day block: what follows without its own date (a
 *   "places to try" list under the plan) does NOT inherit the last day and starts
 *   unticked; rows before the first date (bookings made in advance) stay ticked but
 *   need a date;
 * - "Tổng …" lines are flagged and unticked; side cells outside the mapped columns are
 *   never read;
 * - "Vị trí" holding a maps.app.goo.gl link → the link is kept as the activity link;
 * - start/end on different days ("Ở" 07/06 → 09/06) keep the start, note the end.
 * At most IMPORT_LIMITS.rows rows are returned.
 */
export function tableToRows(
  table: string[][],
  mapping: ColumnMapping,
  opts: { hasHeader: boolean; year: number },
): ImportRow[] {
  const at = (field: ColumnMapping[number]) => mapping.indexOf(field);
  const col = (row: string[], field: ColumnMapping[number]) => {
    const i = at(field);
    return i >= 0 ? (row[i] ?? '') : '';
  };
  const noteCols = mapping.flatMap((f, i) => (f === 'note' ? [i] : []));
  // Columns whose content makes a row "non-empty" (a lone FALSE checkbox does not).
  const contentCols = mapping.flatMap((f, i) =>
    ['date', 'time', 'start', 'end', 'title', 'place', 'note', 'cost', 'link'].includes(f)
      ? [i]
      : [],
  );

  // Day order of the whole table (review PR #13): the day column, plus full dates
  // (with a year) in the start/end cells — a bare "10.30" there is a time, not 10/30.
  const body = opts.hasHeader ? table.slice(1) : table;
  const dayOrder = detectDayOrder(
    body.flatMap((row) => [
      col(row, 'date'),
      ...[col(row, 'time'), col(row, 'start'), col(row, 'end')].filter((v) =>
        /\d[/.-]\d{1,2}[/.-]\d{2,4}/.test(v),
      ),
    ]),
  );

  type Day = { date?: string; dayNumber?: number; yearGuessed?: boolean };
  const out: ImportRow[] = [];
  // Only the DAY COLUMN is inherited (it is filled once per block). A date that comes
  // from a row's own date-time cell applies to that row alone: in a sheet without a
  // day column ("La Gi"), the packing list under the dated rows has no day.
  let blockDay: Day = {};
  let seenDay = false;
  let blankRun = 0;

  for (const row of body) {
    if (out.length >= IMPORT_LIMITS.rows) break;
    if (!contentCols.some((i) => (row[i] ?? '').trim())) {
      blankRun++;
      continue;
    }
    const gap = blankRun >= 2;
    blankRun = 0;
    const warnings: RowWarning[] = [];
    const extraNotes: string[] = [];

    // --- day: the day column (inherited by the rows below), or the date part of this
    // row's own start/time cell (this row only, and it wins: it is the more precise) ---
    if (gap) blockDay = {}; // ≥ 2 empty rows end a day block
    const dayCell = col(row, 'date');
    if (dayCell.trim()) {
      const d = parseDay(dayCell, opts.year, true, dayOrder);
      if (d && 'date' in d) blockDay = { date: d.date, yearGuessed: d.yearGuessed };
      else if (d && 'dayNumber' in d) blockDay = { dayNumber: d.dayNumber };
      else warnings.push('bad-date');
    }
    let rowDay: Day = blockDay;

    let startTime: string | undefined;
    let endTime: string | undefined;
    const startCell = col(row, 'time') || col(row, 'start');
    const startDt = startCell ? readDateTime(startCell, opts.year, dayOrder) : null;
    if (startDt) {
      rowDay = { date: startDt.date, yearGuessed: startDt.yearGuessed };
      startTime = startDt.time;
    } else {
      const t = readTimeCell(startCell);
      if (t.warning) warnings.push(t.warning);
      startTime = t.start;
      endTime = t.end;
    }
    const undated = !rowDay.date && !rowDay.dayNumber;
    // Undated rows BEFORE the first day are bookings made in advance (keep ticked, they
    // just need a date); undated rows AFTER the plan started are a "to try" list (unticked).
    const afterPlan = undated && seenDay;
    if (!undated) seenDay = true;

    const endCell = col(row, 'end');
    if (endCell.trim()) {
      const endDt = readDateTime(endCell, opts.year, dayOrder);
      if (endDt) {
        if (endDt.date === rowDay.date) endTime = endDt.time ?? endTime;
        else extraNotes.push(`Đến ${ddmm(endDt.date)}${endDt.time ? ` ${endDt.time}` : ''}`);
      } else {
        const e = readTimeCell(endCell);
        if (e.warning) warnings.push(e.warning);
        else endTime = e.start;
      }
    }

    // --- text fields; URLs (typed or hyperlinks) are sorted out by makeRow → withLinks ---
    const placeSplit = takeUrls(col(row, 'place'));
    const titleSplit = takeUrls(col(row, 'title'));
    const link = [col(row, 'link'), ...placeSplit.urls, ...titleSplit.urls]
      .filter(Boolean)
      .join(' ');
    // "Khác" / "-" / "Other" in a place column is a placeholder, not a place.
    const placeText = /^(khac|other|-|—|n\/a|none|khong)$/.test(fold(placeSplit.rest))
      ? ''
      : placeSplit.rest;
    const note = [...noteCols.map((i) => cleanLines(row[i])).filter(Boolean), ...extraNotes].join(
      ' · ',
    );
    let title = titleSplit.rest;
    if (!clean(title)) title = placeText; // a sheet that only lists places
    if (!clean(title) && !clean(note)) continue; // e.g. a dated row holding only a side total
    if (!clean(title)) title = note.split(/[.\n]/)[0] ?? note;

    const cost = readCost(col(row, 'cost'));
    if (cost.warning) warnings.push(cost.warning);
    if (rowDay.yearGuessed) warnings.push('year-guessed');
    if (undated) warnings.push('no-date');
    const isTotal = TOTAL_RE.test(fold(title));
    if (isTotal) warnings.push('total-row');

    const paid = readPaid(col(row, 'paid'));
    out.push(
      makeRow({
        date: rowDay.date,
        dayNumber: rowDay.dayNumber,
        startTime,
        endTime,
        title,
        placeText: clean(placeText) && clean(placeText) !== clean(title) ? placeText : undefined,
        note: note && note !== clean(title) ? note : undefined,
        cost: cost.cost,
        link,
        paid,
        payment: readPayment(col(row, 'payment')) ?? (paid ? readPayment(note) : undefined),
        categoryText: col(row, 'category'),
        warnings,
        include: !isTotal && !afterPlan,
      }),
    );
  }
  return out;
}

/** Most activities a day can take (schema cap) — used when applying. */
export const MAX_PER_DAY = LIMITS.activitiesPerDay;
