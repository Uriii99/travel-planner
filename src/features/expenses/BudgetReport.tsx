import { ChevronDown, Copy, Download, Pencil } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { btnPrimary, btnSecondary, CARD_CLS, INPUT_CLS } from '../../components/ui';
import { Dialog } from '../../components/Dialog';
import { updateTripInfo } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { daysBetween, formatDayMonth, todayInVietnam } from '../../lib/dates';
import { getTripPhase } from '../../lib/tripPhase';
import { expensesOn, sumExpenses } from '../../lib/todayLogic';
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
import { formatVnd, formatVndShort, parseVnd } from '../../lib/money';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';
import { CATEGORY_FILL, EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from './categories';

/**
 * The bar's segments are category colours, so how close the budget is lives on the bar's
 * OUTLINE and on the visible percent (review UI-4: an over-budget bar looked like a 99 %
 * one). Ring = box-shadow, not clipped by the bar's overflow-hidden.
 */
const LEVEL_RING: Record<BudgetLevel, string> = {
  none: '',
  ok: '',
  warn: 'ring-2 ring-amber-400 ring-offset-1',
  over: 'ring-2 ring-red-500 ring-offset-1',
};
const LEVEL_TEXT: Record<BudgetLevel, string> = {
  none: 'text-slate-500',
  ok: 'text-slate-500',
  warn: 'text-amber-700',
  over: 'text-red-600',
};

/**
 * Top of the Expenses tab. UI-3: three numbers (Đã chi · Còn lại · Hôm nay) + budget bar
 * always visible; the GĐ4 report (per payment method / category / day, planned vs actual,
 * top expenses, copy-summary, CSV) folds under "Xem báo cáo" — open by default once the
 * trip is over, when the report is the point. Numbers come from the same expenseStats
 * functions as before. Charts are plain CSS bars (0 KB, renders offline).
 */
export function BudgetReport({ trip }: { trip: Trip }) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [budgetEdit, setBudgetEdit] = useState(false);
  const [budgetRaw, setBudgetRaw] = useState('');
  const openBudgetEdit = () => {
    setBudgetRaw(trip.budget != null ? String(trip.budget) : '');
    setBudgetEdit(true);
  };
  const parsedBudget = budgetRaw.trim() ? parseVnd(budgetRaw) : null;
  const budgetInvalid =
    budgetRaw.trim() !== '' && (parsedBudget === null || parsedBudget <= 0 || parsedBudget > 1e12);
  // Budget-only edit reuses updateTripInfo with the unchanged identity fields — dates
  // intact means every day object is preserved as-is (matched by date inside).
  const saveBudget = () => {
    if (budgetInvalid) return;
    const budget = parsedBudget ?? undefined;
    updateTrip(trip.id, (t) =>
      updateTripInfo(t, {
        name: t.name,
        startDate: t.startDate,
        endDate: t.endDate,
        budget,
      }),
    );
    setBudgetEdit(false);
  };
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const [open, setOpen] = useState(() => getTripPhase(trip).phase === 'after');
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
  // Planned costs alone (before the trip) already make a report worth opening.
  const hasReport = hasExpenses || planned.total > 0;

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
  const hasBudget = trip.budget !== undefined && trip.budget > 0;
  const today = todayInVietnam();
  const spentToday = sumExpenses(expensesOn(trip.expenses, today));
  const inTrip = today >= trip.startDate && today <= trip.endDate;

  return (
    <div className="space-y-3">
      {/* Spec §5.4: during a trip the only question is "how much is left" — three numbers
          and the budget bar; the detailed report folds away under "Xem báo cáo". */}
      <section aria-label="Tóm tắt chi tiêu" className={`${CARD_CLS} p-4`}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-caption font-semibold tracking-wide text-slate-500 uppercase">
            Đã chi / Ngân sách
          </p>
          {/* Budget corrections happen mid-trip ("phát sinh thêm") — edit in place instead
              of sending the user back out to the trips list (owner request). */}
          <button
            type="button"
            onClick={openBudgetEdit}
            aria-label={trip.budget == null || trip.budget <= 0 ? 'Đặt ngân sách' : 'Sửa ngân sách'}
            className="-my-1 -mr-1 flex min-h-8 min-w-8 items-center justify-center rounded-chip text-slate-400 outline-none hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <p
            className={`text-3xl font-bold tabular-nums ${level === 'over' ? 'text-red-600' : 'text-brand-900'}`}
            data-testid="spent-total"
          >
            {formatVnd(stats.total)}
          </p>
          {hasBudget && (
            <span className="text-sm font-medium text-slate-500 tabular-nums">
              / {formatVnd(trip.budget!)}
            </span>
          )}
          {hasBudget && stats.percent !== null && (
            <span
              className={`ml-auto text-sm font-semibold tabular-nums ${LEVEL_TEXT[level]}`}
              data-testid="budget-percent"
            >
              {stats.percent}%
            </span>
          )}
        </div>
        {/* F13 (owner's call): "Đã chi" stays the hero — it reconciles with the entries —
            and "Còn lại" answers the real question in a medium line right under it instead
            of hiding in the legend. Over budget: the hero turns red and this line reads
            "Đã vượt Xđ" in dark red — plain words, no negative-number interpretation. */}
        {hasBudget && (
          <p
            className={`mt-1 text-lg font-semibold tabular-nums ${remaining < 0 ? 'text-red-700' : 'text-brand-700'}`}
            data-testid="budget-left"
          >
            {remaining < 0 ? 'Đã vượt ' : 'Còn lại '}
            {formatVnd(Math.abs(remaining))}
          </p>
        )}
        <p className="mt-0.5 text-caption text-slate-500">
          Hôm nay{' '}
          <span className="font-semibold text-slate-700 tabular-nums" data-testid="spent-today">
            {formatVnd(spentToday)}
          </span>
          {!inTrip && ' · ngoài ngày kế hoạch'}
        </p>
        {hasBudget && stats.percent !== null && (
          <div className="mt-3">
            <div
              className={`flex h-2.5 overflow-hidden rounded-full bg-brand-100 ${LEVEL_RING[level]}`}
              role="progressbar"
              aria-label="Đã dùng ngân sách"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, stats.percent)}
            >
              {(Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[])
                .filter((c) => cats[c])
                .sort((a, b) => (cats[b] ?? 0) - (cats[a] ?? 0))
                .map((c) => (
                  <div
                    key={c}
                    aria-hidden="true"
                    className={`h-full transition-all ${CATEGORY_FILL[c]}`}
                    style={{
                      width: `${Math.min(100, ((cats[c] ?? 0) / Math.max(1, trip.budget!)) * 100)}%`,
                    }}
                  />
                ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              {(Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[])
                .filter((c) => cats[c])
                .sort((a, b) => (cats[b] ?? 0) - (cats[a] ?? 0))
                .slice(0, 4)
                .map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1 text-caption text-slate-600"
                  >
                    <i
                      aria-hidden="true"
                      className={`inline-block h-2 w-2 rounded-[3px] ${CATEGORY_FILL[c]}`}
                    />
                    {EXPENSE_CATEGORY_LABEL[c]} {formatVndShort(cats[c]!)}
                  </span>
                ))}
            </div>
            {level === 'warn' && (
              <p className="mt-1.5 text-xs font-semibold text-amber-700">Sắp chạm ngân sách.</p>
            )}
          </div>
        )}
        {!hasBudget && (
          <div className="mt-2 flex items-center gap-2 text-caption text-slate-500">
            <span className="tabular-nums" data-testid="budget-left">
              —
            </span>
            <span>Chưa đặt ngân sách</span>
          </div>
        )}
      </section>

      {hasReport && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="budget-report"
          className="flex min-h-11 w-full items-center justify-between rounded-btn border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
        >
          {open ? 'Thu gọn báo cáo' : 'Xem báo cáo'}
          <ChevronDown
            size={18}
            className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {hasReport && open && (
        <div id="budget-report" className="space-y-3">
          {hasExpenses && (
            <>
              <div
                className={`${CARD_CLS} flex items-center justify-between px-3 py-2 text-xs text-slate-600`}
              >
                <span>
                  TB <b className="tabular-nums">{formatVndShort(stats.avgPerDay)}</b>/ngày
                </span>
                {stats.largest && (
                  <span>
                    Lớn nhất <b className="tabular-nums">{formatVndShort(stats.largest.amount)}</b>
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void copySummary()}
                  className={`${btnSecondary} flex-1 text-xs`}
                >
                  <Copy size={13} />
                  {copied === 'ok'
                    ? 'Đã sao chép!'
                    : copied === 'fail'
                      ? 'Không sao chép được'
                      : 'Sao chép tóm tắt'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadText(
                      `${safeFilename(trip.name)}-chi-tieu.csv`,
                      expensesCsv(trip),
                      'text/csv;charset=utf-8',
                    )
                  }
                  className={`${btnSecondary} flex-1 text-xs`}
                >
                  <Download size={13} />
                  Xuất CSV
                </button>
              </div>
            </>
          )}
          <ReportDetails
            trip={trip}
            total={stats.total}
            cats={cats}
            pay={pay}
            planned={planned.total}
            pvaCat={pvaCat}
            pvaDay={pvaDay}
            top={top}
            maxCat={maxCat}
            maxDay={maxDay}
          />
        </div>
      )}

      {budgetEdit && (
        <Dialog open onClose={() => setBudgetEdit(false)} title="Ngân sách kế hoạch">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveBudget();
            }}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="budget-edit"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Tổng ngân sách (đ)
              </label>
              <input
                id="budget-edit"
                className={INPUT_CLS}
                inputMode="numeric"
                placeholder="Ví dụ: 8.000.000"
                value={budgetRaw}
                autoFocus
                data-autofocus
                onChange={(e) => setBudgetRaw(e.target.value)}
              />
              <p className="mt-1 text-xs text-slate-500">Để trống nếu không muốn đặt ngân sách.</p>
              {budgetInvalid && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                  Ngân sách chưa hợp lệ.
                </p>
              )}
            </div>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setBudgetEdit(false)} className={btnSecondary}>
                Hủy
              </button>
              <button type="submit" disabled={budgetInvalid} className={`${btnPrimary} flex-1`}>
                Lưu ngân sách
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}

/** The GĐ4 report blocks, unchanged — only moved under "Xem báo cáo". */
function ReportDetails({
  trip,
  total,
  cats,
  pay,
  planned,
  pvaCat,
  pvaDay,
  top,
  maxCat,
  maxDay,
}: {
  trip: Trip;
  total: number;
  cats: Partial<Record<ExpenseCategory, number>>;
  pay: Record<PaymentMethod, number>;
  planned: number;
  pvaCat: ReturnType<typeof plannedVsActualByCategory>;
  pvaDay: ReturnType<typeof plannedVsActualByDay>;
  top: Expense[];
  maxCat: number;
  maxDay: number;
}) {
  const stats = { total };
  // The chart row is a Tab stop only while it actually overflows (keyboard scrolling);
  // a chart that fits is no stop at all — its numbers are read from the list after it
  // (review UI-6). Measured on mount, on every resize of the row, and whenever its
  // columns change (new expense days while the report is open: the row's own box keeps
  // its width, so a ResizeObserver alone never fires).
  const [chartScrolls, setChartScrolls] = useState(false);
  const chartRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const measure = () => setChartScrolls(el.scrollWidth > el.clientWidth + 1);
    measure();
    const mo = new MutationObserver(measure);
    mo.observe(el, { childList: true });
    if (typeof ResizeObserver === 'undefined') return () => mo.disconnect();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, []);
  return (
    <>
      {trip.expenses.length > 0 && (
        <div className={`${CARD_CLS} p-3`}>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Theo hình thức thanh toán</p>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {(['cash', 'transfer', 'card'] as const).map((m) => (
              <div key={m} className="rounded-chip bg-slate-50 py-1.5">
                <p className="text-caption text-slate-500">{PAYMENT_METHOD_LABEL[m]}</p>
                <p className="text-sm font-semibold">{formatVndShort(pay[m])}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {Object.keys(cats).length > 0 && (
        <div className={`${CARD_CLS} p-3`}>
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
                      <span className="font-normal text-slate-500">
                        {Math.round(((cats[c] ?? 0) / Math.max(1, stats.total)) * 100)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${CATEGORY_FILL[c]}`}
                      style={{ width: `${Math.round(((cats[c] ?? 0) / maxCat) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {pvaDay.length > 0 && (
        <div className={`${CARD_CLS} p-3`}>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">
            Theo ngày{' '}
            <span className="font-normal">
              (xám: dự kiến · xanh: thực tế · đỏ sọc: vượt dự kiến)
            </span>
          </p>
          {/* F17: values are direct labels above the bars (never hover-only), over-planned
              days get diagonal stripes + a red bold label — not red alone — and the whole
              series is mirrored in a visually-hidden list so screen readers / keyboard
              users get every number without a mouse. The planned value is a visible grey
              "/300k" under each day too (review UI-6: it was bar height + hover only).
              The scroller itself is a named, focusable group (Chrome focuses scrollable
              boxes anyway — an aria-hidden one was an unnamed tab stop, axe
              aria-hidden-focus); only its columns are hidden, the list below reads them. */}
          <div
            role="group"
            aria-label="Biểu đồ chi theo ngày — số liệu đọc ở danh sách ngay sau"
            ref={chartRef}
            tabIndex={chartScrolls ? 0 : undefined}
            className="flex h-32 items-end gap-1 overflow-x-auto rounded outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            {pvaDay.map((d) => {
              const over = d.actual > d.planned && d.planned > 0;
              return (
                <div
                  key={d.date}
                  aria-hidden="true"
                  // min-w-12 (48 px): the value label above the bars ("12,5tr", bold when
                  // over ≈ 40 px) must fit its own column — at 36 px neighbouring labels ran
                  // into each other (review UI-6; earlier min-w-6 → 9 for the dd/mm label,
                  // review PR #47). The row scrolls sideways (overflow-x-auto) instead.
                  className="flex min-w-12 flex-1 flex-col items-center gap-0.5"
                  title={`${formatDayMonth(d.date)}: dự kiến ${formatVnd(d.planned)} · thực tế ${formatVnd(d.actual)}`}
                >
                  <span
                    className={`text-caption leading-none whitespace-nowrap tabular-nums ${over ? 'font-bold text-red-600' : 'text-slate-600'}`}
                  >
                    {d.actual > 0 ? formatVndShort(d.actual) : ''}
                  </span>
                  <div className="flex h-16 w-full items-end justify-center gap-px">
                    <div
                      className="w-1/2 rounded-t bg-slate-300"
                      style={{ height: `${Math.round((d.planned / maxDay) * 64)}px` }}
                    />
                    <div
                      className={`w-1/2 rounded-t ${over ? 'bar-stripes bg-red-400' : 'bg-brand-500'}`}
                      style={{ height: `${Math.round((d.actual / maxDay) * 64)}px` }}
                    />
                  </div>
                  <span className="text-caption text-slate-500">{formatDayMonth(d.date)}</span>
                  <span
                    className="text-caption leading-none whitespace-nowrap text-slate-500 tabular-nums"
                    data-planned=""
                  >
                    {d.planned > 0 ? `/${formatVndShort(d.planned)}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
          <ul className="sr-only" data-testid="day-chart-text">
            {pvaDay.map((d) => (
              <li key={d.date}>
                {`${formatDayMonth(d.date)}: dự kiến ${formatVnd(d.planned)}, thực tế ${formatVnd(d.actual)}${
                  d.actual > d.planned && d.planned > 0 ? ' — vượt dự kiến' : ''
                }`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {planned > 0 && (
        <div className={`${CARD_CLS} p-3`}>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">
            Dự kiến ({formatVndShort(planned)}) vs thực tế ({formatVndShort(stats.total)})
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
                    <span className="w-24 shrink-0 text-right text-caption text-slate-500">
                      {formatVndShort(r.planned)}/{formatVndShort(r.actual)}
                    </span>
                  </div>
                );
              })}
          </div>
          <p className="mt-1.5 text-caption text-slate-500">
            Xám: dự kiến (hoạt động + đặt chỗ) · Xanh/đỏ: thực tế (đỏ = vượt dự kiến)
          </p>
        </div>
      )}

      {top.length > 0 && (
        <div className={`${CARD_CLS} p-3`}>
          <p className="mb-1.5 text-xs font-semibold text-slate-500">Khoản chi lớn nhất</p>
          <ol className="space-y-1 text-sm">
            {top.map((e, i) => (
              <li key={e.id} className="flex items-center gap-2">
                <span className="w-4 text-xs text-slate-500">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate">
                  {e.note || EXPENSE_CATEGORY_LABEL[e.category]}{' '}
                  <span className="text-xs text-slate-500">{formatDayMonth(e.date)}</span>
                </span>
                <span className="font-semibold">{formatVnd(e.amount)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
