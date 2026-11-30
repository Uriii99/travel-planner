import { applyImport, type ApplyOptions, type ImportTarget } from '../../lib/import/apply';
import type { ImportRow } from '../../lib/import/types';
import { formatVnd } from '../../lib/money';

export type ImportSummary =
  | {
      ok: true;
      activities: number;
      days: number;
      expenses: number;
      expenseTotal: number;
      withCoords: number;
      skipped: number;
    }
  | { ok: false; error: string };

/**
 * What "Nhập" would write, measured by a dry run of the very same `applyImport` (pure) on
 * the same rows/target/options — so the line before saving can never disagree with the
 * result (ticked + placeable rows only, duplicates and full days skipped, paid rows →
 * expenses deduplicated). Only NEW activities/expenses are counted when merging.
 */
export function summarizeImport(
  rows: ImportRow[],
  target: ImportTarget,
  options: ApplyOptions,
): ImportSummary {
  const res = applyImport(rows, target, options);
  if (!res.ok) return res;
  const before = target.kind === 'existing' ? target.trip : undefined;
  const oldActivities = new Set(before?.days.flatMap((d) => d.activities.map((a) => a.id)));
  const oldExpenses = new Set(before?.expenses.map((e) => e.id));
  const days = new Set<string>();
  let withCoords = 0;
  for (const d of res.trip.days)
    for (const a of d.activities)
      if (!oldActivities.has(a.id)) {
        days.add(d.date);
        if (a.place) withCoords++;
      }
  const added = res.trip.expenses.filter((e) => !oldExpenses.has(e.id));
  return {
    ok: true,
    activities: res.added,
    days: days.size,
    expenses: added.length,
    expenseTotal: added.reduce((s, e) => s + e.amount, 0),
    withCoords,
    skipped: res.skipped,
  };
}

/** "Nhập 30 hoạt động vào 3 ngày · 27 khoản chi 10.713.362đ · 5 điểm có tọa độ". */
export function summaryLine(s: Extract<ImportSummary, { ok: true }>): string {
  const parts = [`Nhập ${s.activities} hoạt động vào ${s.days} ngày`];
  if (s.expenses > 0) parts.push(`${s.expenses} khoản chi ${formatVnd(s.expenseTotal)}`);
  parts.push(`${s.withCoords} điểm có tọa độ`);
  if (s.skipped > 0) parts.push(`bỏ qua ${s.skipped} dòng trùng/đầy ngày`);
  return parts.join(' · ');
}
