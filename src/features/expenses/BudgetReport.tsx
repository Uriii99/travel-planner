import { Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { daysBetween, formatDayMonth, todayInVietnam } from '../../lib/dates';
import {
  budgetStats,
  byCategory,
  byDate,
  byPaymentMethod,
  plannedTotal,
  plannedVsActualByCategory,
} from '../../lib/expenseStats';
import { formatVnd, formatVndShort } from '../../lib/money';
import type { ExpenseCategory, Trip } from '../../types/trip';
import { EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from './categories';

/** Progress bar colour thresholds per ROADMAP: neutral < 80%, amber >= 80%, red when over. */
function budgetBarColor(percent: number | null): string {
  if (percent === null) return 'bg-blue-500';
  if (percent > 100) return 'bg-red-500';
  if (percent >= 80) return 'bg-amber-500';
  return 'bg-emerald-500';
}

/** Compact plain-text summary for pasting into Zalo/Messenger (GĐ4). */
function summaryText(trip: Trip): string {
  const total = trip.expenses.reduce((s, e) => s + e.amount, 0);
  const lines = [`${trip.name} — tổng chi ${formatVnd(total)}`];
  if (trip.budget) {
    lines.push(
      `Ngân sách ${formatVnd(trip.budget)} — đã dùng ${Math.round((total / trip.budget) * 100)}%`,
    );
  }
  const cats = byCategory(trip.expenses);
  const catStr = (Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[])
    .filter((c) => cats[c])
    .map((c) => `${EXPENSE_CATEGORY_LABEL[c]} ${formatVndShort(cats[c]!)}`)
    .join(', ');
  if (catStr) lines.push(catStr);
  const pay = byPaymentMethod(trip.expenses);
  const payStr = (['cash', 'transfer', 'card'] as const)
    .filter((m) => pay[m] > 0)
    .map((m) => `${PAYMENT_METHOD_LABEL[m]} ${formatVndShort(pay[m])}`)
    .join(', ');
  if (payStr) lines.push(payStr);
  return lines.join('\n');
}

/** CSV with BOM so Excel reads Vietnamese correctly (ROADMAP acceptance criterion). */
function expensesCsv(trip: Trip): string {
  const header = 'Ngày,Danh mục,Thanh toán,Số tiền,Ghi chú';
  const rows = [...trip.expenses]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const note = (e.note ?? '').replace(/"/g, '""');
      return `${e.date},${EXPENSE_CATEGORY_LABEL[e.category]},${PAYMENT_METHOD_LABEL[e.paymentMethod]},${e.amount},"${note}"`;
    });
  return '﻿' + [header, ...rows].join('\r\n');
}

function download(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function BudgetReport({ trip }: { trip: Trip }) {
  const [copied, setCopied] = useState(false);
  const stats = useMemo(() => {
    const tripDays = daysBetween(trip.startDate, trip.endDate) + 1;
    const elapsed = Math.max(
      1,
      Math.min(tripDays, daysBetween(trip.startDate, todayInVietnam()) + 1),
    );
    return budgetStats(trip.expenses, trip.budget, tripDays, elapsed);
  }, [trip]);
  const cats = useMemo(() => byCategory(trip.expenses), [trip.expenses]);
  const pay = useMemo(() => byPaymentMethod(trip.expenses), [trip.expenses]);
  const days = useMemo(() => byDate(trip.expenses), [trip.expenses]);
  const planned = useMemo(() => plannedTotal(trip), [trip]);
  const pva = useMemo(() => plannedVsActualByCategory(trip), [trip]);
  const maxCat = Math.max(1, ...Object.values(cats));
  const maxDay = Math.max(1, ...days.map((d) => d.total));

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(trip));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 p-4 text-white">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs opacity-85">Tổng đã chi</p>
            <p className="text-2xl font-bold">{formatVnd(stats.total)}</p>
          </div>
          <div className="text-right text-xs opacity-90">
            <p>TB {formatVndShort(stats.avgPerDay)}/ngày</p>
            {stats.largest && (
              <p className="mt-0.5">
                Lớn nhất {formatVndShort(stats.largest.amount)}
                {stats.largest.note ? ` (${stats.largest.note.slice(0, 16)})` : ''}
              </p>
            )}
          </div>
        </div>
        {trip.budget !== undefined && stats.percent !== null && (
          <div className="mt-3">
            <div className="flex justify-between text-xs">
              <span>
                Ngân sách {formatVndShort(trip.budget)} · còn {formatVndShort(stats.remaining ?? 0)}
              </span>
              <span className="font-semibold">{stats.percent}%</span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/25">
              <div
                className={`h-full rounded-full transition-all ${budgetBarColor(stats.percent)}`}
                style={{ width: `${Math.min(100, stats.percent)}%` }}
              />
            </div>
            {stats.percent > 100 && (
              <p className="mt-1 text-xs font-semibold text-red-200">
                Vượt ngân sách {formatVndShort(-(stats.remaining ?? 0))}!
              </p>
            )}
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => void copySummary()}
            className="flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/15 text-xs font-medium active:bg-white/25"
          >
            <Copy size={13} />
            {copied ? 'Đã sao chép!' : 'Sao chép tóm tắt'}
          </button>
          <button
            onClick={() =>
              download(`${trip.name}-chi-tieu.csv`, expensesCsv(trip), 'text/csv;charset=utf-8')
            }
            className="flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/15 text-xs font-medium active:bg-white/25"
          >
            <Download size={13} />
            Xuất CSV
          </button>
        </div>
      </div>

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
        {pay.cash > 0 && (
          <p className="mt-1.5 text-xs text-slate-400">
            Cần chuẩn bị ít nhất {formatVnd(pay.cash)} tiền mặt.
          </p>
        )}
      </div>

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
                    <span className="font-medium">{formatVndShort(cats[c]!)}</span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${Math.round(((cats[c] ?? 0) / maxCat) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {days.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Theo ngày</p>
          <div className="flex h-20 items-end gap-1">
            {days.map((d) => (
              <div key={d.date} className="flex flex-1 flex-col items-center gap-0.5">
                <div
                  className="w-full rounded-t bg-teal-500"
                  style={{ height: `${Math.max(4, Math.round((d.total / maxDay) * 64))}px` }}
                  title={`${d.date}: ${formatVnd(d.total)}`}
                />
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
            {pva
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
            Xám: dự kiến · Xanh/đỏ: thực tế (đỏ = vượt dự kiến)
          </p>
        </div>
      )}
    </div>
  );
}
