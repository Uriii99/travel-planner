import { ChevronDown, Copy, Download, Info, Pencil, Pin, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Chip } from '../../components/Chip';
import { btnPrimary, btnSecondary, CARD_CLS, INPUT_CLS } from '../../components/ui';
import { Dialog } from '../../components/Dialog';
import { setTripBudget } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import { formatDayMonth, todayInVietnam, weekdayVi } from '../../lib/dates';
import { isOutsideTrip } from '../../lib/tripRange';
import { useNow } from '../../lib/useNow';
import { expensesOn, sumExpenses } from '../../lib/todayLogic';
import { spreadAll } from '../../lib/bookingSpread';
import { downloadText, safeFilename } from '../../lib/download';
import { expensesCsv, summaryText } from '../../lib/expenseReport';
import { EXPENSE_GROUP_LABEL, EXPENSE_GROUPS, type ExpenseGroup } from '../../lib/expenseGroups';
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
import {
  CATEGORY_FILL,
  EXPENSE_CATEGORY_LABEL,
  knownCategory,
  PAYMENT_METHOD_LABEL,
} from './categories';

/**
 * #68: the bar's segments are category colours, so the budget level is NOT drawn as a
 * colour on the bar. It is an icon + text line above the bar (never colour alone), and the
 * bar is scaled to max(budget, spent) with a 100% mark, so an overspend is visibly longer.
 */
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
export function BudgetReport({
  trip,
  group = '',
  onGroup,
}: {
  trip: Trip;
  /** The expense list's "Nhóm" filter — the overview card's group buttons toggle it. */
  group?: ExpenseGroup | '';
  onGroup?: (g: ExpenseGroup) => void;
}) {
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
  // A ticking clock (once a minute, and on returning to the app), "today" a memo dep: an
  // app left open overnight re-labels the average (before → during → after the trip) and
  // "Hôm nay" instead of keeping the first day's state (review PR #64).
  const now = useNow(60_000);
  const today = todayInVietnam(now);
  const stats = useMemo(
    () => budgetStats(trip.expenses, trip.budget, trip.startDate, trip.endDate, today),
    [trip.expenses, trip.budget, trip.startDate, trip.endDate, today],
  );
  // Open by default once the trip is over — following the ticking clock, so a page left
  // open past the last day opens it too; a tap by the user wins from then on (review PR #70).
  const [openSet, setOpenSet] = useState<boolean | null>(null);
  const open = openSet ?? stats.phase === 'after';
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
  // #68: the bar spans max(budget, spent) so an overspend stays visible past the 100% mark.
  const barScale = Math.max(trip.budget ?? 0, stats.total, 1);
  // Today's share, spread entries included (owner decision, mockup booking-rental-split
  // §3): night 2 of a 3-night stay counts today — the list still shows the payment on the
  // day it was made, so the line under it names where the spread part comes from.
  const todayParts = useMemo(
    () => expensesOn(spreadAll(trip.expenses), today),
    [trip.expenses, today],
  );
  const spentToday = sumExpenses(todayParts);
  const spreadToday = todayParts.filter((e) => (e.spreadDays ?? 1) > 1);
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
        {spreadToday.length > 0 && (
          <p className="text-caption text-slate-500" data-testid="spread-today">
            gồm {formatVndShort(sumExpenses(spreadToday))} chia từ{' '}
            {[
              ...new Set(
                spreadToday.map((e) => e.note || EXPENSE_CATEGORY_LABEL[knownCategory(e.category)]),
              ),
            ].join(', ')}
          </p>
        )}
        {hasBudget && stats.percent !== null && (
          <div className="mt-3">
            {(level === 'warn' || level === 'over') && (
              <p
                className={`mb-1.5 flex items-center gap-1 text-sm font-semibold ${LEVEL_TEXT[level]}`}
                data-testid="budget-status"
              >
                <TriangleAlert size={14} aria-hidden="true" />
                {level === 'over' ? 'Vượt ngân sách' : 'Sắp chạm ngân sách'}
              </p>
            )}
            <div
              className="relative flex h-2.5 overflow-hidden rounded-full bg-brand-100"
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
                    style={{ width: `${((cats[c] ?? 0) / barScale) * 100}%` }}
                  />
                ))}
              <div
                aria-hidden="true"
                data-testid="budget-tick"
                className="absolute inset-y-0 w-0.5 bg-slate-800"
                style={{ left: `${Math.min(99.5, (trip.budget! / barScale) * 100)}%` }}
              />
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
          onClick={() => setOpenSet(!open)}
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
                      expensesCsv(trip, today),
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
                startDate={trip.startDate}
                endDate={trip.endDate}
                categories={catList}
                days={days}
                openDay={inTrip ? today : null}
                group={group}
                onGroup={onGroup}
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

type Tone = 'accent' | 'plain' | 'over' | 'warn';
type Pill = { label: string; value: string; unit?: string; note: string; tone: Tone };

const short = formatVndShort;
/** "~" marks an estimated allocation (budget per day, spendable per day); real spend has none. */
const approx = (n: number) => `~${short(n)}`;

/**
 * Left pill: variable spending ("Phát sinh") per day so far (mockup expense-groups §2) —
 * fixed costs and spending outside the trip's days are left out.
 */
function averagePill(s: BudgetStats): Pill {
  const label = 'Phát sinh mỗi ngày';
  if (s.avgPerDay === null) {
    // A one-day trip has no day 2: its average only exists once it is over (review PR #64).
    const note =
      s.tripDays === 1
        ? 'Sẽ hiện khi chuyến đi kết thúc'
        : s.phase === 'before'
          ? 'có từ ngày 2 của chuyến'
          : 'có từ mai (cần 1 ngày đã qua)';
    return { label, value: '—', note, tone: 'accent' };
  }
  const value = short(s.avgPerDay);
  if (s.phase === 'after')
    return {
      label,
      value,
      unit: '/ngày',
      note: `${short(s.avgBase)} ÷ ${s.tripDays} ngày${
        s.futureTotal > 0 ? ` · không tính ${short(s.futureTotal)} chia sau ngày về` : ''
      }`,
      tone: 'accent',
    };
  // No "ngân sách ~X/ngày" any more: the budget includes fixed costs, so it does not
  // compare with variable spending.
  const extra = s.futureTotal > 0 ? ` · chưa tính ${short(s.futureTotal)} của các ngày sau` : '';
  return { label, value, unit: '/ngày', note: `${s.daysDone} ngày đã qua${extra}`, tone: 'accent' };
}

/** Right pill: what is left to spend (during), the plan (before), the verdict (after). */
function pacePill(s: BudgetStats, startDate: string, endDate: string): Pill {
  const hasBudget = s.budgetPerDay !== null;
  if (s.phase === 'before') {
    if (!hasBudget)
      return {
        label: 'Chưa đi',
        value: String(s.tripDays),
        unit: ' ngày',
        note: `bắt đầu ${formatDayMonth(startDate)}`,
        tone: 'plain',
      };
    // What is left after everything logged so far (deposits, tickets…), over the trip's
    // days (mockup expense-groups §2) — not the whole budget ÷ days.
    const label = 'Mỗi ngày được tiêu';
    const from = `từ ${formatDayMonth(startDate)}`;
    const remaining = s.remaining!;
    if (remaining < 0)
      return {
        label,
        value: 'Đã vượt',
        note: `vượt ngân sách ${short(-remaining)} · ${from}`,
        tone: 'over',
      };
    if (remaining === 0)
      return { label, value: '0đ', note: `đã dùng hết ngân sách · ${from}`, tone: 'warn' };
    return {
      label,
      value: approx(s.perDayLeft!),
      note: `còn ${short(remaining)} ÷ ${s.tripDays} ngày · ${from}`,
      tone: 'plain',
    };
  }
  if (s.phase === 'after') {
    if (!hasBudget)
      return {
        label: 'Chuyến',
        value: String(s.tripDays),
        unit: ' ngày',
        note: `${formatDayMonth(startDate)} – ${formatDayMonth(endDate)}`,
        tone: 'plain',
      };
    // The budget's share for variable spending: budget − fixed − outside, per trip day.
    const perDay = s.variableBudgetPerDay!;
    if (perDay <= 0)
      return {
        label: 'So với ngân sách',
        value: '0đ',
        unit: '/ngày',
        note: 'cố định và ngoài kế hoạch đã dùng hết ngân sách',
        tone: 'over',
      };
    const diff = s.avgPerDay! - perDay;
    return {
      label: 'So với ngân sách',
      value: approx(perDay),
      unit: '/ngày',
      note:
        diff === 0
          ? 'đúng bằng ngân sách'
          : `${diff > 0 ? 'cao hơn' : 'thấp hơn'} ${approx(Math.abs(diff))} mỗi ngày`,
      tone: diff > 0 ? 'over' : 'plain',
    };
  }
  const day = `Ngày ${s.dayIndex}/${s.tripDays}`;
  const left = s.daysLeft === 1 ? 'ngày cuối' : `còn ${s.daysLeft} ngày, tính cả hôm nay`;
  if (!hasBudget) return { label: 'Tiến độ chuyến', value: day, note: left, tone: 'plain' };
  const label = s.daysLeft === 1 ? 'Hôm nay còn được tiêu' : 'Từ nay mỗi ngày được tiêu';
  const remaining = s.remaining!;
  // Never a negative per-day number: plain words, like "Đã vượt Xđ" on the hero (F13).
  if (remaining < 0)
    return {
      label,
      value: 'Đã vượt',
      note: `vượt ngân sách ${short(-remaining)} · ${day}`,
      tone: 'over',
    };
  if (remaining === 0)
    return { label, value: '0đ', note: `đã dùng hết ngân sách · ${day}`, tone: 'warn' };
  return s.daysLeft === 1
    ? { label, value: approx(remaining), note: `${day} · ngày cuối`, tone: 'plain' }
    : { label, value: approx(s.perDayLeft!), note: `${day} · ${left}`, tone: 'plain' };
}

/**
 * The report's summary card (mockup v9): average so far + what is left to spend on top,
 * then category totals for the whole trip, then the same per day (newest first, one
 * compact row each, tap to open).
 */
/**
 * (i) help for the overview card: plain words, state-specific, opened inline (never a
 * hover popover — there is no hover on phones). Closed by default; it lives inside the
 * folded report, so it resets whenever the report is closed and opened again.
 */
function OverviewHelp({ stats }: { stats: BudgetStats }) {
  const hasBudget = stats.budgetPerDay !== null;
  // The three groups first, in every phase (mockup expense-groups §2).
  const rows: [string, string][] = [
    [
      'Cố định',
      'khoản ghi từ Đặt chỗ (phòng, vé xe, thuê xe…) hoặc khoản bạn tick “Khoản cố định”. Đã chốt từ trước nên không vào “Phát sinh mỗi ngày”.',
    ],
    [
      'Phát sinh',
      'chi trong các ngày của chuyến, không phải khoản cố định (ăn uống, Grab, vé tham quan…).',
    ],
    ['Ngoài kế hoạch', 'khoản không cố định có ngày trước ngày đi hoặc sau ngày về.'],
  ];
  if (stats.phase === 'during') {
    rows.push([
      'Phát sinh mỗi ngày',
      'chỉ tính khoản phát sinh của các ngày đã qua, không gồm hôm nay và khoản ghi cho ngày sau, nên con số giữ nguyên suốt cả ngày.',
    ]);
    if (hasBudget)
      rows.push([
        'Từ nay mỗi ngày được tiêu',
        'ngân sách còn lại (đã trừ mọi khoản, kể cả cố định) chia đều cho những ngày còn lại của chuyến, tính cả hôm nay.',
      ]);
  } else if (stats.phase === 'before') {
    if (hasBudget)
      rows.push([
        'Mỗi ngày được tiêu',
        'ngân sách còn lại (đã trừ các khoản đã ghi, kể cả cố định) chia đều cho số ngày của chuyến.',
      ]);
    rows.push([
      'Phát sinh mỗi ngày',
      stats.tripDays === 1
        ? 'sẽ hiện khi chuyến đi kết thúc.'
        : 'sẽ bắt đầu hiện sau khi hết ngày đầu tiên.',
    ]);
  } else {
    rows.push([
      'Phát sinh trung bình cả chuyến',
      'tổng khoản phát sinh chia đều cho số ngày đi (không gồm cố định và ngoài kế hoạch).',
    ]);
    if (hasBudget)
      rows.push([
        'So với ngân sách',
        'phần ngân sách dành cho phát sinh (ngân sách trừ cố định và ngoài kế hoạch) chia cho số ngày đi.',
      ]);
  }
  return (
    <div className="space-y-1.5">
      {rows.map(([term, text]) => (
        <p key={term}>
          <strong className="font-semibold text-slate-700">{term}:</strong> {text}
        </p>
      ))}
      <p className="text-slate-500">
        Bấm từng nhóm để xem các khoản của nhóm đó. Đổi nhóm: sửa khoản chi, tick hoặc bỏ tick
        “Khoản cố định”, hoặc đổi ngày.
      </p>
    </div>
  );
}

/** Short visible labels so three fit one row at 320 px; the full name is read out. */
const GROUP_BUTTON: Record<ExpenseGroup, { icon?: typeof Pin; text: string }> = {
  fixed: { icon: Pin, text: 'Cố định' },
  variable: { text: 'Phát sinh' },
  outside: { icon: TriangleAlert, text: 'Ngoài KH' },
};

/**
 * The three expense groups (mockup expense-groups §2): each a button that toggles the
 * list's "Nhóm" filter. Their totals always add up to "Đã chi".
 */
function GroupButtons({
  totals,
  group,
  onGroup,
}: {
  totals: BudgetStats['groups'];
  group: ExpenseGroup | '';
  onGroup?: (g: ExpenseGroup) => void;
}) {
  return (
    <div role="group" aria-label="Nhóm chi tiêu" className="mt-2.5 grid grid-cols-3 gap-1.5">
      {EXPENSE_GROUPS.map((g) => {
        const { icon: Icon, text } = GROUP_BUTTON[g];
        const on = group === g;
        return (
          <button
            key={g}
            type="button"
            aria-pressed={on}
            // The full group name and the amount, spelled out ("Ngoài KH" is short for it).
            aria-label={`${EXPENSE_GROUP_LABEL[g]} ${formatVnd(totals[g])}`}
            onClick={() => onGroup?.(g)}
            className={`flex min-h-11 min-w-0 flex-col items-start justify-center rounded-chip border px-2.5 py-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-700 ${
              on
                ? 'border-brand-500 bg-brand-50'
                : 'border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-1 text-caption text-slate-600">
              {Icon && <Icon size={11} aria-hidden="true" className="shrink-0" />}
              <span className="truncate">{text}</span>
            </span>
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              {short(totals[g])}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function SpendingCard({
  stats,
  startDate,
  endDate,
  categories,
  days,
  openDay,
  group,
  onGroup,
}: {
  stats: BudgetStats;
  startDate: string;
  endDate: string;
  categories: { category: ExpenseCategory; amount: number }[];
  days: DayCategories[];
  openDay: string | null;
  group: ExpenseGroup | '';
  onGroup?: (g: ExpenseGroup) => void;
}) {
  const [showInfo, setShowInfo] = useState(false);
  return (
    <section aria-labelledby="avg-title" className={`${CARD_CLS} p-4`}>
      <div className="flex items-center gap-1.5">
        <h3 id="avg-title" className="text-xs font-semibold text-slate-500">
          Tổng quan chi tiêu
        </h3>
        <button
          type="button"
          aria-label="Giải thích tổng quan chi tiêu"
          aria-expanded={showInfo}
          aria-controls="avg-info"
          onClick={() => setShowInfo((v) => !v)}
          className="-my-1.5 flex h-9 w-9 items-center justify-center rounded-full text-slate-500 outline-none hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-700"
        >
          <Info size={16} aria-hidden="true" />
        </button>
      </div>
      {showInfo && (
        <div
          id="avg-info"
          className="mt-2 rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-normal text-slate-600"
        >
          <OverviewHelp stats={stats} />
        </div>
      )}
      <GroupButtons totals={stats.groups} group={group} onGroup={onGroup} />
      <div className="mt-2 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
        <StatPill {...averagePill(stats)} />
        <StatPill {...pacePill(stats, startDate, endDate)} />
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
          <DayBreakdown
            key={openDay ?? ''}
            days={days}
            openDay={openDay}
            trip={{ startDate, endDate }}
          />
        </div>
      )}
    </section>
  );
}

const VALUE_TONE: Record<Tone, string> = {
  accent: 'text-brand-700',
  plain: 'text-slate-900',
  over: 'text-red-700',
  warn: 'text-amber-700',
};
const NOTE_TONE: Record<Tone, string> = {
  accent: 'text-slate-500',
  plain: 'text-slate-500',
  over: 'font-semibold text-red-700',
  warn: 'font-semibold text-amber-700',
};

function StatPill({ label, value, unit, note, tone }: Pill) {
  return (
    <div className="min-w-0 rounded-chip border border-slate-200 bg-slate-50 px-3 py-2.5">
      <p className="text-caption text-slate-500">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${VALUE_TONE[tone]}`}>
        {value}
        {unit && <span className="text-sm font-medium text-slate-500">{unit}</span>}
      </p>
      <p className={`mt-0.5 text-caption leading-snug ${NOTE_TONE[tone]}`}>{note}</p>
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
function DayBreakdown({
  days,
  openDay,
  trip,
}: {
  days: DayCategories[];
  openDay: string | null;
  trip: { startDate: string; endDate: string };
}) {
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
                  <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-slate-800">
                    {weekdayVi(d.date)}, {formatDayMonth(d.date)}
                    {/* Same warning as the list's day group (issue #61): a spread part or
                        an entry past the trip dates shows up here too (review PR #64). */}
                    {isOutsideTrip(trip, d.date) && (
                      <Chip tone="amber">
                        <TriangleAlert size={12} aria-hidden="true" />
                        Ngoài ngày chuyến đi
                      </Chip>
                    )}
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
                  {e.note || EXPENSE_CATEGORY_LABEL[knownCategory(e.category)]}{' '}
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
