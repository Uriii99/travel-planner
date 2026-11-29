import { fixYearRollover } from './apply';
import { guessMapping, isHeaderRow } from './columns';
import { linesToRows } from './lines';
import { tableToRows } from './rows';
import type { ColumnMapping, ImportRow, SourceResult } from './types';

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
