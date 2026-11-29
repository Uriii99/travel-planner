import { fixYearRollover } from './apply';
import { guessMapping, isHeaderRow, isSummaryTable } from './columns';
import { linesToRows } from './lines';
import { tableToRows } from './rows';
import type { ColumnField, ColumnMapping, ImportRow, SourceResult } from './types';

/** First non-empty row index of a table (titles above the header are common). */
export function firstDataRow(rows: string[][]): number {
  const i = rows.findIndex((r) => r.some((c) => c.trim()));
  return i < 0 ? 0 : i;
}

export type TablePlan = {
  rows: string[][]; // trimmed of leading blank/title rows
  hasHeader: boolean;
  mapping: ColumnMapping;
};

/**
 * How to read a table: skip leading blank rows; if one of the first 5 rows is a header,
 * start there (a sheet often has a title row like "Lịch trình Đà Lạt" above it).
 */
export function planTable(table: string[][], year: number): TablePlan {
  const start = firstDataRow(table);
  const probe = table.slice(start, start + 5);
  const headerAt = probe.findIndex(isHeaderRow);
  const rows = table.slice(start + Math.max(0, headerAt));
  const hasHeader = headerAt >= 0;
  return { rows, hasHeader, mapping: guessMapping(rows, hasHeader, year) };
}

export type SheetInfo = {
  index: number;
  name: string;
  /** Rows with real content (a row of lone TRUE/FALSE checkboxes does not count). */
  contentRows: number;
  /** A cross-tab of monthly totals — nothing to import. */
  summary: boolean;
  score: number;
};

const isContentCell = (c: string) => {
  const t = c.trim();
  return t !== '' && !/^(true|false)$/i.test(t);
};

/**
 * Describe every sheet so the dialog can label them and open the most plan-like one:
 * a header with an activity column and a date/time column scores highest; summary
 * sheets and empty ones score lowest. (A workbook often starts with an unrelated
 * sheet — a shopping log, a yearly summary — before the trip sheets.)
 */
export function describeSheets(
  sheets: { name: string; rows: string[][] }[],
  year: number,
): SheetInfo[] {
  return sheets.map((s, index) => {
    const contentRows = s.rows.filter((r) => r.some(isContentCell)).length;
    const summary = isSummaryTable(s.rows);
    let score = -1;
    if (!summary && contentRows > 0) {
      const plan = planTable(s.rows, year);
      const has = (f: ColumnField) => plan.mapping.includes(f);
      score =
        (plan.hasHeader ? 2 : 0) +
        (has('title') ? 2 : 0) +
        (has('date') || has('start') || has('time') ? 3 : 0) +
        (has('cost') ? 1 : 0) +
        Math.min(contentRows, 200) / 200;
    }
    return { index, name: s.name, contentRows, summary, score };
  });
}

export const bestSheet = (infos: SheetInfo[]): number =>
  infos.reduce((best, s) => (s.score > (infos[best]?.score ?? -Infinity) ? s.index : best), 0);

/** Raw source → preview rows (year rollover already fixed, so the preview is honest). */
export function buildRows(
  source: Exclude<SourceResult, { kind: 'tripJson' }>,
  opts: { year: number; sheet?: number; plan?: TablePlan },
): ImportRow[] {
  if (source.kind === 'lines') return fixYearRollover(linesToRows(source.lines, opts.year));
  const sheet = source.sheets[opts.sheet ?? 0] ?? source.sheets[0]!;
  const plan = opts.plan ?? planTable(sheet.rows, opts.year);
  return fixYearRollover(
    tableToRows(plan.rows, plan.mapping, { hasHeader: plan.hasHeader, year: opts.year }),
  );
}
