import { ChevronDown, Copy, Download, Pencil } from 'lucide-react';
import { useMemo, useState } from 'react';
import { btnPrimary, btnSecondary, CARD_CLS, INPUT_CLS } from '../../components/ui';
import { Dialog } from '../../components/Dialog';
import { setTripBudget } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { daysBetween, formatDayMonth, todayInVietnam, weekdayVi } from '../../lib/dates';
import { getTripPhase } from '../../lib/tripPhase';
import { expensesOn, sumExpenses } from '../../lib/todayLogic';
import { downloadText, safeFilename } from '../../lib/download';
import { expensesCsv, summaryText } from '../../lib/expenseReport';
import {
  budgetStats,
  byCategory,
  categoryTotals,
  categoryTotalsByDay,
  byPaymentMethod,
  budgetLevel,
  topExpenses,
  type BudgetLevel,
  type BudgetStats,
  type DayCategories,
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
  // Budget-only edit: patches just the budget (setTripBudget), never the days.
  const saveBudget = () => {
    if (budgetInvalid) return;
    const budget = parsedBudget ?? undefined;
    updateTrip(trip.id, (t) => setTripBudget(t, budget));
    setBudgetEdit(false);
  };
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const [open, setOpen] = useState(() => getTripPhase(trip).phase === 'after');
  // One "today" per render, also a memo dep: an app left open overnight re-labels the
  // average (before → during → after the trip) instead of keeping the first day's state.
  const today = todayInVietnam();
  const stats = useMemo(() => {
    const tripDays = daysBetween(trip.startDate, trip.endDate) + 1;
    const elapsed = daysBetween(trip.startDate, today) + 1;
    return budgetStats(trip.expenses, trip.budget, tripDays, elapsed);
  }, [trip.expenses, trip.budget, trip.startDate, trip.endDate, today]);
  const cats = useMemo(() => byCategory(trip.expenses), [trip.expenses]);
  const pay = useMemo(() => byPaymentMethod(trip.expenses), [trip.expenses]);
  const top = useMemo(() => topExpenses(trip.expenses, 5), [trip.expenses]);
  const catList = useMemo(() => categoryTotals(trip.expenses), [trip.expenses]);
  const days = useMemo(() => categoryTotalsByDay(trip.expenses), [trip.expenses]);
  const hasExpenses = trip.expenses.length > 0;
  // Every report block is built from expenses (planned costs are no longer compared), so
  // with none yet there is nothing to open.
  const hasReport = hasExpenses;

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
          aria-controls={open ? 'budget-report' : undefined}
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
              <SpendingCard
                stats={stats}
                categories={catList}
                days={days}
                openDay={inTrip ? today : null}
              />
            </>
          )}
          <ReportDetails trip={trip} pay={pay} top={top} />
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

/** Days shown in "Theo danh mục · mỗi ngày" before "Xem thêm" — keeps a long trip's card short. */
const DAY_LIMIT = 5;

/**
 * The report's summary card: average per day + largest expense on top, then category totals
 * for the whole trip, then the same per day (newest first, one compact row each, tap to open).
 * The average waits for the trip to start; after the trip it divides by every trip day.
 */
function SpendingCard({
  stats,
  categories,
  days,
  openDay,
}: {
  stats: BudgetStats;
  categories: { category: ExpenseCategory; amount: number }[];
  days: DayCategories[];
  openDay: string | null;
}) {
  const avgNote = !stats.started
    ? 'Chưa tới ngày đi'
    : stats.ended
      ? `tổng chuyến ÷ ${stats.avgDays} ngày`
      : `đã chi ÷ ${stats.avgDays} ngày đã qua`;
  return (
    <section aria-labelledby="avg-title" className={`${CARD_CLS} p-4`}>
      <h3 id="avg-title" className="text-xs font-semibold text-slate-500">
        Trung bình mỗi ngày
      </h3>
      <div className="mt-2.5 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        <StatPill
          label="Trung bình 1 ngày"
          value={stats.started ? `TB ${formatVndShort(stats.avgPerDay)}/ngày` : '—'}
          note={avgNote}
          accent
        />
        {stats.largest && (
          <StatPill
            label="Khoản chi cao nhất"
            value={`Lớn nhất ${formatVndShort(stats.largest.amount)}`}
            note={stats.largest.note || EXPENSE_CATEGORY_LABEL[stats.largest.category]}
          />
        )}
      </div>
      {categories.length > 0 && (
        <div className="mt-3 border-t border-dashed border-slate-200 pt-3">
          <h4 className="mb-2 text-xs font-semibold text-slate-500">Theo danh mục · cả chuyến</h4>
          <CategoryRows items={categories} total={stats.total} />
        </div>
      )}
      {days.length > 0 && (
        <div className="mt-3 border-t border-dashed border-slate-200 pt-3">
          <h4 className="mb-1 text-xs font-semibold text-slate-500">Theo danh mục · mỗi ngày</h4>
          {/* key: a new day (app left open overnight) starts from the new today. */}
          <DayBreakdown key={openDay ?? ''} days={days} openDay={openDay} />
        </div>
      )}
    </section>
  );
}

function StatPill({
  label,
  value,
  note,
  accent,
}: {
  label: string;
  value: string;
  note: string;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-chip border border-slate-200 bg-slate-50 px-3 py-2.5">
      <p className="text-caption text-slate-500">{label}</p>
      <p
        className={`mt-0.5 text-base font-bold tabular-nums ${accent ? 'text-brand-700' : 'text-slate-900'}`}
      >
        {value}
      </p>
      <p className="mt-0.5 truncate text-caption text-slate-500" title={note}>
        {note}
      </p>
    </div>
  );
}

/** One row per category: name, a bar as wide as its share, amount · share. */
function CategoryRows({
  items,
  total,
}: {
  items: { category: ExpenseCategory; amount: number }[];
  total: number;
}) {
  return (
    <ul className="space-y-2">
      {items.map(({ category, amount }) => {
        const pct = Math.round((amount / Math.max(1, total)) * 100);
        return (
          <li
            key={category}
            className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-2.5 text-xs"
          >
            <span className="flex items-center gap-1.5 whitespace-nowrap text-slate-700">
              <i
                aria-hidden="true"
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${CATEGORY_FILL[category]}`}
              />
              {EXPENSE_CATEGORY_LABEL[category]}
            </span>
            <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-100">
              <span
                className={`block h-full rounded-full ${CATEGORY_FILL[category]}`}
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="text-right whitespace-nowrap text-slate-500 tabular-nums">
              <b className="font-semibold text-slate-900">{formatVndShort(amount)}</b> · {pct}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Per-day category totals. Each day is one compact row (date, total, a thin mix bar) that
 * opens to the category rows — a long trip stays scannable. Only the newest DAY_LIMIT days
 * show until "Xem thêm". During the trip, today starts open.
 */
function DayBreakdown({ days, openDay }: { days: DayCategories[]; openDay: string | null }) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(
    () => new Set(openDay ? [openDay] : []),
  );
  const [showAll, setShowAll] = useState(false);
  // Future-dated expenses sit above today: never hide the row that starts open.
  const limit = Math.max(DAY_LIMIT, days.findIndex((d) => d.date === openDay) + 1);
  const shown = showAll ? days : days.slice(0, limit);
  const toggle = (date: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  return (
    <>
      <ul className="divide-y divide-slate-100">
        {shown.map((d) => {
          const isOpen = opened.has(d.date);
          const panelId = `day-cats-${d.date}`;
          return (
            <li key={d.date}>
              <button
                type="button"
                onClick={() => toggle(d.date)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? panelId : undefined}
                className="grid min-h-11 w-full gap-1.5 rounded-chip py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
              >
                <span className="flex items-baseline gap-2 text-sm">
                  <span className="flex-1 font-semibold text-slate-800">
                    {weekdayVi(d.date)}, {formatDayMonth(d.date)}
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatVnd(d.total)}
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={`shrink-0 self-center text-slate-500 transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
                  />
                </span>
                {!isOpen && (
                  <span
                    aria-hidden="true"
                    className="flex h-1.5 overflow-hidden rounded-full bg-slate-100"
                  >
                    {d.categories.map(({ category, amount }) => (
                      <span
                        key={category}
                        className={`h-full ${CATEGORY_FILL[category]}`}
                        style={{ width: `${(amount / Math.max(1, d.total)) * 100}%` }}
                      />
                    ))}
                  </span>
                )}
              </button>
              {isOpen && (
                <div id={panelId} className="pt-0.5 pb-3">
                  <CategoryRows items={d.categories} total={d.total} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {days.length > limit && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="mt-1 flex min-h-11 w-full items-center justify-center gap-1 rounded-btn border border-slate-200 bg-white text-sm font-semibold text-brand-700 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
        >
          {showAll ? 'Thu gọn' : `Xem thêm ${days.length - limit} ngày`}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform motion-reduce:transition-none ${showAll ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </>
  );
}

/** The GĐ4 report blocks under "Xem báo cáo" (category totals now live in SpendingCard). */
function ReportDetails({
  trip,
  pay,
  top,
}: {
  trip: Trip;
  pay: Record<PaymentMethod, number>;
  top: Expense[];
}) {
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
