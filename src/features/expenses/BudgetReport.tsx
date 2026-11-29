import { Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { daysBetween, formatDayMonth, todayInVietnam } from '../../lib/dates';
import { downloadText, safeFilename } from '../../lib/download';
import { expensesCsv, summaryText } from '../../lib/expenseReport';
import {
  budgetStats,
  byCategory,
  byPaymentMethod,
  plannedTotal,
  plannedVsActualByCategory,
  plannedVsActualByDay,
  budgetLevel,
  topExpenses,
  type BudgetLevel,
} from '../../lib/expenseStats';
import { formatVnd, formatVndShort } from '../../lib/money';
import type { ExpenseCategory, Trip } from '../../types/trip';
import { EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from './categories';

const BAR_COLOR: Record<BudgetLevel, string> = {
  none: 'bg-brand-500',
  ok: 'bg-emerald-400',
  warn: 'bg-amber-400',
  over: 'bg-red-500',
};

/**
 * Budget & end-of-trip report (GĐ4) on top of the Expenses tab: key numbers, budget bar,
 * per payment method / category / day, planned vs actual, top expenses, copy-summary and
 * CSV export. Charts are plain CSS bars — no chart library (0 KB, renders offline).
 */
export function BudgetReport({ trip }: { trip: Trip }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const stats = useMemo(() => {
    const tripDays = daysBetween(trip.startDate, trip.endDate) + 1;
    const elapsed = daysBetween(trip.startDate, todayInVietnam()) + 1;
    return budgetStats(trip.expenses, trip.budget, tripDays, elapsed);
  }, [trip.expenses, trip.budget, trip.startDate, trip.endDate]);
  const cats = useMemo(() => byCategory(trip.expenses), [trip.expenses]);
  const pay = useMemo(() => byPaymentMethod(trip.expenses), [trip.expenses]);
  const planned = useMemo(() => plannedTotal(trip), [trip]);
  const pvaCat = useMemo(() => plannedVsActualByCategory(trip), [trip]);
  const pvaDay = useMemo(
    () => plannedVsActualByDay(trip).filter((d) => d.planned > 0 || d.actual > 0),
    [trip],
  );
  const top = useMemo(() => topExpenses(trip.expenses, 5), [trip.expenses]);
  const maxCat = Math.max(1, ...Object.values(cats));
  const maxDay = Math.max(1, ...pvaDay.map((d) => Math.max(d.planned, d.actual)));
  const hasExpenses = trip.expenses.length > 0;

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(trip));
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    setTimeout(() => setCopied(null), 2000);
  };

  const remaining = stats.remaining ?? 0;
  const level = budgetLevel(stats.total, trip.budget);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 p-4 text-white">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs opacity-85">Tổng đã chi</p>
            <p className="text-2xl font-bold">{formatVnd(stats.total)}</p>
          </div>
          {hasExpenses && (
            <div className="text-right text-xs opacity-90">
              <p>TB {formatVndShort(stats.avgPerDay)}/ngày</p>
              {stats.largest && (
                <p className="mt-0.5">Lớn nhất {formatVndShort(stats.largest.amount)}</p>
              )}
            </div>
          )}
        </div>
        {trip.budget !== undefined && trip.budget > 0 && stats.percent !== null && (
          <div className="mt-3">
            <div className="flex justify-between text-xs">
              <span>
                Ngân sách {formatVndShort(trip.budget)} ·{' '}
                {remaining >= 0
                  ? `còn ${formatVndShort(remaining)}`
                  : `vượt ${formatVndShort(-remaining)}`}
              </span>
              <span className="font-semibold">{stats.percent}%</span>
            </div>
            <div
              className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/25"
              role="progressbar"
              aria-label="Đã dùng ngân sách"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, stats.percent)}
            >
              <div
                className={`h-full rounded-full transition-all ${BAR_COLOR[level]}`}
                style={{ width: `${Math.min(100, stats.percent)}%` }}
              />
            </div>
            {level === 'over' ? (
              <p className="mt-1 text-xs font-semibold text-red-100">
                Đã vượt ngân sách {formatVnd(-remaining)}!
              </p>
            ) : level === 'warn' ? (
              <p className="mt-1 text-xs font-semibold text-amber-100">Sắp chạm ngân sách.</p>
            ) : null}
          </div>
        )}
        {hasExpenses && (
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => void copySummary()}
              className="flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/15 text-xs font-medium active:bg-white/25"
            >
              <Copy size={13} />
              {copied === 'ok'
                ? 'Đã sao chép!'
                : copied === 'fail'
                  ? 'Không sao chép được'
                  : 'Sao chép tóm tắt'}
            </button>
            <button
              onClick={() =>
                downloadText(
                  `${safeFilename(trip.name)}-chi-tieu.csv`,
                  expensesCsv(trip),
                  'text/csv;charset=utf-8',
                )
              }
              className="flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/15 text-xs font-medium active:bg-white/25"
            >
              <Download size={13} />
              Xuất CSV
            </button>
          </div>
        )}
      </div>

      {hasExpenses && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Theo hình thức thanh toán</p>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {(['cash', 'transfer', 'card'] as const).map((m) => (
              <div key={m} className="rounded-lg bg-slate-50 py-1.5">
                <p className="text-[11px] text-slate-500">{PAYMENT_METHOD_LABEL[m]}</p>
                <p className="text-sm font-semibold">{formatVndShort(pay[m])}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {Object.keys(cats).length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Theo danh mục</p>
          <div className="space-y-1.5">
            {(Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[])
              .filter((c) => cats[c])
              .sort((a, b) => (cats[b] ?? 0) - (cats[a] ?? 0))
              .map((c) => (
                <div key={c}>
                  <div className="flex justify-between text-xs">
                    <span>{EXPENSE_CATEGORY_LABEL[c]}</span>
                    <span className="font-medium">
                      {formatVndShort(cats[c]!)}{' '}
                      <span className="font-normal text-slate-400">
                        {Math.round(((cats[c] ?? 0) / Math.max(1, stats.total)) * 100)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand-500"
                      style={{ width: `${Math.round(((cats[c] ?? 0) / maxCat) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {pvaDay.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-500">
            Theo ngày <span className="font-normal">(xám: dự kiến · xanh/đỏ: thực tế)</span>
          </p>
          <div className="flex h-24 items-end gap-1 overflow-x-auto">
            {pvaDay.map((d) => (
              <div
                key={d.date}
                className="flex min-w-6 flex-1 flex-col items-center gap-0.5"
                title={`${formatDayMonth(d.date)}: dự kiến ${formatVnd(d.planned)} · thực tế ${formatVnd(d.actual)}`}
              >
                <div className="flex h-16 w-full items-end justify-center gap-px">
                  <div
                    className="w-1/2 rounded-t bg-slate-300"
                    style={{ height: `${Math.round((d.planned / maxDay) * 64)}px` }}
                  />
                  <div
                    className={`w-1/2 rounded-t ${d.actual > d.planned && d.planned > 0 ? 'bg-red-400' : 'bg-teal-500'}`}
                    style={{ height: `${Math.round((d.actual / maxDay) * 64)}px` }}
                  />
                </div>
                <span className="text-[9px] text-slate-400">
                  {formatDayMonth(d.date).slice(0, 5)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {planned.total > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-500">
            Dự kiến ({formatVndShort(planned.total)}) vs thực tế ({formatVndShort(stats.total)})
          </p>
          <div className="space-y-1.5">
            {pvaCat
              .filter((r) => r.planned > 0 || r.actual > 0)
              .map((r) => {
                const max = Math.max(1, r.planned, r.actual);
                return (
                  <div key={r.category} className="flex items-center gap-2 text-xs">
                    <span className="w-20 shrink-0">{EXPENSE_CATEGORY_LABEL[r.category]}</span>
                    <div className="flex-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-300"
                          style={{ width: `${(r.planned / max) * 100}%` }}
                        />
                      </div>
                      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${r.actual > r.planned ? 'bg-red-400' : 'bg-emerald-500'}`}
                          style={{ width: `${(r.actual / max) * 100}%` }}
                        />
                      </div>
                    </div>
                    <span className="w-24 shrink-0 text-right text-[11px] text-slate-500">
                      {formatVndShort(r.planned)}/{formatVndShort(r.actual)}
                    </span>
                  </div>
                );
              })}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">
            Xám: dự kiến (hoạt động + đặt chỗ) · Xanh/đỏ: thực tế (đỏ = vượt dự kiến)
          </p>
        </div>
      )}

      {top.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Khoản chi lớn nhất</p>
          <ol className="space-y-1 text-sm">
            {top.map((e, i) => (
              <li key={e.id} className="flex items-center gap-2">
                <span className="w-4 text-xs text-slate-400">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate">
                  {e.note || EXPENSE_CATEGORY_LABEL[e.category]}{' '}
                  <span className="text-xs text-slate-400">{formatDayMonth(e.date)}</span>
                </span>
                <span className="font-semibold">{formatVnd(e.amount)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
