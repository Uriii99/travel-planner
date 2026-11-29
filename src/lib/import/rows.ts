import { LIMITS } from '../../types/limits';
import { parseVnd } from '../money';
import { categoryFromName, guessCategory } from './category';
import { parseDay } from './dates';
import { cap, clean } from './text';
import { excelFractionToTime, parseTimes } from './times';
import { IMPORT_LIMITS, type ColumnMapping, type ImportRow, type RowWarning } from './types';

/** Text caps = tripSchema limits, so a preview row can always be saved. */
export const TEXT_CAPS = { title: 500, note: 5000, place: 500 } as const;
export const MAX_COST = 1e12;

let seq = 0;
export const rowKey = () => `r${++seq}`;

/** Fields every row builder fills the same way. */
export function makeRow(
  r: Omit<ImportRow, 'key' | 'include' | 'warnings' | 'category'> & {
    warnings?: RowWarning[];
    categoryText?: string;
  },
): ImportRow {
  const warnings = new Set(r.warnings ?? []);
  const title = cap(clean(r.title), TEXT_CAPS.title);
  const note = r.note ? cap(r.note.trim(), TEXT_CAPS.note) : undefined;
  const placeText = r.placeText ? cap(clean(r.placeText), TEXT_CAPS.place) : undefined;
  if (title.cut || note?.cut || placeText?.cut) warnings.add('truncated');
  const category =
    (r.categoryText && categoryFromName(r.categoryText)) ||
    guessCategory(title.value, placeText?.value, note?.value);
  return {
    key: rowKey(),
    include: true,
    date: r.date,
    dayNumber: r.dayNumber,
    startTime: r.startTime,
    endTime: r.startTime ? r.endTime : undefined,
    title: title.value,
    placeText: placeText?.value || undefined,
    note: note?.value || undefined,
    cost: r.cost,
    category,
    warnings: [...warnings],
  };
}

/** Money cell → integer VND, or a warning when there is text we do not understand. */
export function readCost(raw: string): { cost?: number; warning?: RowWarning } {
  const s = raw.trim();
  if (!s || /^(-|—|0|free|mien phi|miễn phí|không|khong)$/i.test(s)) return {};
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
 * Table → rows. Day cells left empty inherit the previous row's day (merged cells and
 * "one date per block" sheets are the norm). Rows with no title, place or note are
 * skipped silently; at most IMPORT_LIMITS.rows rows are returned.
 */
export function tableToRows(
  table: string[][],
  mapping: ColumnMapping,
  opts: { hasHeader: boolean; year: number },
): ImportRow[] {
  const col = (row: string[], field: ColumnMapping[number]) => {
    const i = mapping.indexOf(field);
    return i >= 0 ? (row[i] ?? '') : '';
  };
  const noteCols = mapping.flatMap((f, i) => (f === 'note' ? [i] : []));
  const out: ImportRow[] = [];
  let lastDay: { date?: string; dayNumber?: number; yearGuessed?: boolean } = {};

  for (const row of opts.hasHeader ? table.slice(1) : table) {
    if (out.length >= IMPORT_LIMITS.rows) break;
    const warnings: RowWarning[] = [];

    const dayCell = col(row, 'date');
    if (dayCell.trim()) {
      const d = parseDay(dayCell, opts.year, true);
      if (d && 'date' in d) lastDay = { date: d.date, yearGuessed: d.yearGuessed };
      else if (d && 'dayNumber' in d) lastDay = { dayNumber: d.dayNumber };
      else warnings.push('bad-date');
    }

    const timeCell = readTimeCell(col(row, 'time') || col(row, 'start'));
    if (timeCell.warning) warnings.push(timeCell.warning);
    const startTime = timeCell.start;
    let endTime = timeCell.end;
    const endCell = col(row, 'end');
    if (endCell.trim()) {
      const e = readTimeCell(endCell);
      if (e.warning) warnings.push(e.warning);
      else endTime = e.start;
    }

    const placeText = col(row, 'place');
    const note = noteCols
      .map((i) => clean(row[i]))
      .filter(Boolean)
      .join(' · ');
    let title = col(row, 'title');
    if (!clean(title)) title = placeText; // a sheet that only lists places
    if (!clean(title) && !clean(note)) continue;
    if (!clean(title)) title = note.split(/[.\n]/)[0] ?? note;

    const cost = readCost(col(row, 'cost'));
    if (cost.warning) warnings.push(cost.warning);
    if (lastDay.yearGuessed) warnings.push('year-guessed');
    if (!lastDay.date && !lastDay.dayNumber) warnings.push('no-date');

    out.push(
      makeRow({
        date: lastDay.date,
        dayNumber: lastDay.dayNumber,
        startTime,
        endTime,
        title,
        placeText: clean(placeText) && clean(placeText) !== clean(title) ? placeText : undefined,
        note: note && note !== clean(title) ? note : undefined,
        cost: cost.cost,
        categoryText: col(row, 'category'),
        warnings,
      }),
    );
  }
  return out;
}

/** Most activities a day can take (schema cap) — used when applying. */
export const MAX_PER_DAY = LIMITS.activitiesPerDay;
