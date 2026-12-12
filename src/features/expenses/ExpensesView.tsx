import { BudgetReport } from './BudgetReport';
import { ChevronDown, Pencil, Pin, Plus, Trash2, TriangleAlert, Wallet } from 'lucide-react';
import {
  CATEGORY_CHIP,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_ICON,
  EXPENSE_CATEGORY_LABEL,
  knownCategory,
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHODS,
  paymentMethodLabel,
} from './categories';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { formatDayMonth, todayInVietnam, weekdayVi } from '../../lib/dates';
import { getTripPhase } from '../../lib/tripPhase';
import { formatVnd } from '../../lib/money';
import { isOutsideTrip } from '../../lib/tripRange';
import { useNow } from '../../lib/useNow';
import { sumExpenses } from '../../lib/todayLogic';
import { deleteExpense, restoreExpense } from '../../store/tripOps';
import { showToast, useToast } from '../../store/toast';
import { useTrips } from '../../store/trips';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';
import { filterExpenses } from '../../lib/expenseStats';
import { perDayText, spreadUnitOf } from '../bookings/bookingExpense';
import {
  EXPENSE_GROUP_LABEL,
  EXPENSE_GROUPS,
  expenseGroup,
  isFixed,
  type ExpenseGroup,
} from '../../lib/expenseGroups';

/**
 * Filter-chip look (F12): pill shape — distinct from form pickers (rounded-btn) so a
 * filter never reads as a form field. Active = the app's one solid-brand language
 * (bg-brand-400/text-brand-900, same as btnPrimary/picker active). Idle stays quiet on
 * brand-50; both states pass contrast (brand-800/brand-50 far above 4.5:1, brand-900 on
 * brand-400 ≈ 7.9:1) and share the standard focus ring. min-h-11 (44 px): the spec's
 * touch-target floor (docs/ui_ux_design.md, section 9) — short date chips sit close together, so
 * 36 px let a tap land on the neighbour (review UI-6).
 */
const filterChipCls = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-full px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-700 ${
    active
      ? 'bg-brand-400 text-brand-900'
      : 'bg-brand-50 text-brand-800 hover:bg-brand-100 active:bg-brand-100'
  }`;

/**
 * Expenses tab: entries grouped by day (newest first) with per-day totals, edit and
 * delete. Offline-safe — everything is a pure trip mutation flowing into the sync queue.
 */
export function ExpensesView({
  trip,
  onAdd,
  onEdit,
  reveal = null,
}: {
  trip: Trip;
  /** Optional date: a day's own "+ Thêm chi tiêu" pre-fills it. */
  onAdd: (date?: string) => void;
  onEdit: (expense: Expense) => void;
  /** TripPage's pending "Xem" target — used only to lift filters that would hide it. */
  reveal?: { tab: string; id: string; auto?: boolean } | null;
}) {
  const fltId = useId();
  const updateTrip = useTrips((s) => s.updateTrip);
  const [catFilter, setCatFilter] = useState<ExpenseCategory | ''>('');
  const [payFilter, setPayFilter] = useState<PaymentMethod | ''>('');
  const [dateFilter, setDateFilter] = useState('');
  // "Nhóm" (mockup expense-groups §3): also set from the overview card's group buttons.
  const [groupFilter, setGroupFilter] = useState<ExpenseGroup | ''>('');
  // #69: explicit open/closed choices; anything not set follows the trip-phase default.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [outsideToggle, setOutsideToggle] = useState<boolean | undefined>(undefined);

  const filtering = Boolean(catFilter || payFilter || dateFilter || groupFilter);
  const sorted = filterExpenses(trip.expenses, {
    category: catFilter || undefined,
    paymentMethod: payFilter || undefined,
    date: dateFilter || undefined,
  })
    .filter((e) => !groupFilter || expenseGroup(e, trip) === groupFilter)
    .sort((a, b) =>
      a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
    );
  const expenseDates = [...new Set(trip.expenses.map((e) => e.date))].sort();
  // An active date filter stays visible (and can be tapped off) even when its day no
  // longer has expenses — otherwise the group could vanish and leave an unexplained
  // "no match" list (review UI-6).
  const dateChips =
    dateFilter && !expenseDates.includes(dateFilter)
      ? [...expenseDates, dateFilter].sort()
      : expenseDates;
  const clearFilters = () => {
    setCatFilter('');
    setPayFilter('');
    setDateFilter('');
    setGroupFilter('');
  };
  // "Xem" on an expense the active filters hide would scroll to nothing — lift the
  // filters once for that reveal so the row renders and TripPage's poll finds it (review
  // UI-6 round 4). Auto reveals never touch the user's filters (they flash only what is
  // already on screen), and a filter re-applied afterwards is left alone.
  const handledReveal = useRef<typeof reveal>(null);
  const revealHidden = Boolean(
    reveal &&
    reveal.tab === 'expenses' &&
    !reveal.auto &&
    filtering &&
    trip.expenses.some((e) => e.id === reveal.id) &&
    !sorted.some((e) => e.id === reveal.id),
  );
  useEffect(() => {
    if (!revealHidden || handledReveal.current === reveal) return;
    // Deferred like Itinerary's day jump (react-hooks/set-state-in-effect); the reveal
    // poll keeps retrying for 600 ms.
    const t = setTimeout(() => {
      handledReveal.current = reveal;
      setCatFilter('');
      setPayFilter('');
      setDateFilter('');
      setGroupFilter('');
    }, 0);
    return () => clearTimeout(t);
  }, [reveal, revealHidden]);
  /**
   * Row "Xóa": delete now, undo from the toast (spec §1.2 rule 5 — undo beats asking).
   * Focus would fall to <body> with the removed button: hand it to the neighbour row's
   * delete button (same pattern as the itinerary's removeActivity, review PR #38).
   */
  const undoBatch = useRef<{
    undo: () => void;
    items: { index: number; e: Expense }[];
  } | null>(null);
  const removeExpense = (e: Expense) => {
    const index = trip.expenses.findIndex((x) => x.id === e.id);
    if (index < 0) return;
    const shown = sorted.map((x) => x.id);
    const neighbour: string | undefined =
      shown[shown.indexOf(e.id) + 1] ?? shown[shown.indexOf(e.id) - 1];
    updateTrip(trip.id, (t) => deleteExpense(t, e.id));
    setTimeout(() => {
      const row = neighbour ? document.querySelector(`[data-reveal-id="${neighbour}"]`) : null;
      const btn =
        row?.querySelector<HTMLElement>('button[aria-label="Xóa khoản chi"]') ??
        document.querySelector<HTMLElement>('[data-add-expense]');
      btn?.focus();
    });
    // Deletes made while the previous delete's toast is still up share ONE undo — the
    // single toast would otherwise drop the earlier undo, and with no confirm left that
    // delete would be final (review PR #55).
    const prev = undoBatch.current;
    const items =
      prev && useToast.getState().toast?.undo === prev.undo
        ? [...prev.items, { index, e }]
        : [{ index, e }];
    const undo = () => {
      let lost = 0;
      updateTrip(trip.id, (t) => {
        let next = t;
        // Newest first, so each index is the one it had when it was deleted.
        for (const it of [...items].reverse()) {
          const r = restoreExpense(next, it.index, it.e);
          if (r === next && !next.expenses.some((x) => x.id === it.e.id)) lost += 1;
          next = r;
        }
        return next;
      });
      if (lost) showToast('Không hoàn tác được — đã đủ số khoản chi tối đa');
    };
    undoBatch.current = { undo, items };
    showToast(
      items.length > 1
        ? `Đã xóa ${items.length} khoản chi`
        : `Đã xóa “${e.note || EXPENSE_CATEGORY_LABEL[knownCategory(e.category)]}”`,
      undo,
    );
  };

  // "đêm" for a hotel booking's entry or an unlinked stay, "ngày" otherwise (decision #8).
  const unitOf = (e: Expense) => spreadUnitOf(e, trip.bookings);

  const byDate = new Map<string, Expense[]>();
  for (const e of sorted) {
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }

  // #69: days fold by the trip phase — during the trip only today is open, before/after
  // everything is folded. A tap overrides that; a filter or a "Xem" target opens the day
  // holding the match. Days outside the trip range collect in one folded block at the bottom.
  // A ticking clock, like BudgetReport's: a tab left open past midnight moves the open day
  // and the empty quick-add group to the new today (review PR #70).
  const now = useNow(60_000);
  const today = todayInVietnam(now);
  const during = getTripPhase(trip, now).phase === 'during';
  const revealDate = reveal ? trip.expenses.find((e) => e.id === reveal.id)?.date : undefined;
  const isOpen = (
    date: string,
    fallback = filtering || date === revealDate || (during && date === today),
  ) => toggled[date] ?? fallback;
  const entries = [...byDate.entries()];
  const inRange = entries.filter(([d]) => !isOutsideTrip(trip, d));
  const outside = entries.filter(([d]) => isOutsideTrip(trip, d));
  // In the trip, today always has a group (even empty) so it can take a quick entry.
  if (during && !filtering && trip.expenses.length > 0 && !byDate.has(today))
    inRange.push([today, []]);
  inRange.sort(([a], [b]) => b.localeCompare(a));
  const outsideOpenNow =
    outsideToggle ?? (filtering || (revealDate !== undefined && isOutsideTrip(trip, revealDate)));
  // Same for a fold: "Xem" on a row in a day (or the "Ngoài ngày chuyến đi" block) the user folded
  // would scroll to nothing — drop that one fold choice once for the reveal (review PR #70).
  // Auto reveals leave folds alone, like filters.
  const handledFold = useRef<typeof reveal>(null);
  const revealFolded = Boolean(
    reveal &&
    reveal.tab === 'expenses' &&
    !reveal.auto &&
    revealDate !== undefined &&
    (toggled[revealDate] === false || (isOutsideTrip(trip, revealDate) && outsideToggle === false)),
  );
  useEffect(() => {
    if (!revealFolded || handledFold.current === reveal || revealDate === undefined) return;
    // Deferred like the filter lift above; the reveal poll keeps retrying for 600 ms.
    const t = setTimeout(() => {
      handledFold.current = reveal;
      setToggled((t) => {
        const rest = { ...t };
        delete rest[revealDate];
        return rest;
      });
      if (isOutsideTrip(trip, revealDate)) setOutsideToggle(undefined);
    }, 0);
    return () => clearTimeout(t);
  }, [reveal, revealFolded, revealDate, trip]);
  const groupsToShow = [
    ...inRange.map(([date, items]) => ({ date, items, out: false, open: isOpen(date) })),
    ...outside.map(([date, items]) => ({ date, items, out: true, open: isOpen(date, true) })),
  ];
  const firstOut = groupsToShow.findIndex((g) => g.out);
  const dayKeys = inRange.map(([d]) => d);
  // "Tất cả" = every day AND the "Ngoài ngày chuyến đi" block with its days, merged into
  // the user's other choices (review PR #70).
  const allDaysOpen =
    dayKeys.every((d) => isOpen(d)) &&
    (outside.length === 0 || (outsideOpenNow && outside.every(([d]) => isOpen(d, true))));
  const setAllDays = (open: boolean) => {
    setToggled((t) => ({
      ...t,
      ...Object.fromEntries([...inRange, ...outside].map(([d]) => [d, open])),
    }));
    if (outside.length) setOutsideToggle(open);
  };
  const toggleDay = (date: string, open: boolean) => setToggled((t) => ({ ...t, [date]: open }));
  const inTotal = inRange.reduce((s, [, items]) => s + sumExpenses(items), 0);
  const outsideTotal = outside.reduce((s, [, items]) => s + sumExpenses(items), 0);
  const outsideCount = outside.reduce((n, [, items]) => n + items.length, 0);

  return (
    <div className="space-y-4">
      {/* The speed dial ("+ Chi tiêu") owns quick-add on this tab (UI-6 — the old inline
          button under the numbers was its duplicate); only the empty state keeps its own. */}
      <BudgetReport
        trip={trip}
        group={groupFilter}
        onGroup={(g) => setGroupFilter(groupFilter === g ? '' : g)}
      />

      {/* Shown whenever there ARE expenses — keyed on the filtered list, a filter with no
          match used to hide the bar and its own "Xóa lọc" button (no way back). */}
      {trip.expenses.length > 0 && (
        // F12: the three <select> filters become chip groups that WRAP (never a clipped or
        // sideways-scrolling row — chip-collection-reflow). Same single-value filter state
        // as before; a pressed chip toggles off when tapped again. Group captions double as
        // the groups' accessible names (aria-labelledby), matching the old select labels.
        <div className="space-y-2" data-testid="expense-filters">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-labelledby={`${fltId}-cat`}
          >
            <span id={`${fltId}-cat`} className="mr-0.5 text-caption font-medium text-slate-500">
              Danh mục
            </span>
            {EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={catFilter === c}
                onClick={() => setCatFilter(catFilter === c ? '' : c)}
                className={filterChipCls(catFilter === c)}
              >
                {EXPENSE_CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-labelledby={`${fltId}-pay`}
          >
            <span id={`${fltId}-pay`} className="mr-0.5 text-caption font-medium text-slate-500">
              Thanh toán
            </span>
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={payFilter === m}
                onClick={() => setPayFilter(payFilter === m ? '' : m)}
                className={filterChipCls(payFilter === m)}
              >
                {PAYMENT_METHOD_LABEL[m]}
              </button>
            ))}
          </div>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-labelledby={`${fltId}-group`}
          >
            <span id={`${fltId}-group`} className="mr-0.5 text-caption font-medium text-slate-500">
              Nhóm
            </span>
            {EXPENSE_GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={groupFilter === g}
                onClick={() => setGroupFilter(groupFilter === g ? '' : g)}
                className={filterChipCls(groupFilter === g)}
              >
                {EXPENSE_GROUP_LABEL[g]}
              </button>
            ))}
          </div>
          {(dateChips.length > 1 || dateFilter) && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-labelledby={`${fltId}-date`}
            >
              <span id={`${fltId}-date`} className="mr-0.5 text-caption font-medium text-slate-500">
                Ngày
              </span>
              {dateChips.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={dateFilter === d}
                  aria-label={`${weekdayVi(d)} ${formatDayMonth(d)}`}
                  onClick={() => setDateFilter(dateFilter === d ? '' : d)}
                  className={`${filterChipCls(dateFilter === d)} tabular-nums`}
                >
                  {formatDayMonth(d)}
                </button>
              ))}
            </div>
          )}
          {filtering && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-11 rounded-btn px-2 text-sm font-medium text-brand-700 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
            >
              Xóa lọc
            </button>
          )}
        </div>
      )}

      {/* Also with only out-of-trip days (deposits before the trip): the block needs it too. */}
      {(dayKeys.length > 0 || outside.length > 0) && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-slate-500 tabular-nums">
            {outside.length > 0 &&
              !filtering &&
              `${formatVnd(inTotal)} trong chuyến · ${formatVnd(outsideTotal)} ngoài ngày chuyến đi`}
          </p>
          <button
            type="button"
            onClick={() => setAllDays(!allDaysOpen)}
            className="min-h-11 shrink-0 px-3 text-sm font-medium text-brand-700 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            {allDaysOpen ? 'Thu gọn tất cả' : 'Mở tất cả'}
          </button>
        </div>
      )}

      {sorted.length === 0 && filtering ? (
        <div className="rounded-card border-2 border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
          Không có khoản chi nào khớp bộ lọc.{' '}
          <button onClick={clearFilters} className="font-medium text-brand-700">
            Xóa lọc
          </button>
        </div>
      ) : sorted.length === 0 ? (
        <div className="rounded-card border-2 border-dashed border-slate-300 py-10 text-center">
          <Wallet size={28} className="mx-auto text-slate-300" />
          <p className="mt-2 font-medium text-slate-600">Chưa có khoản chi nào</p>
          <p className="mt-1 text-sm text-slate-500">
            Bấm "+ Chi tiêu" để ghi khoản đầu tiên — mất chưa tới 10 giây.
          </p>
          <Button onClick={() => onAdd()} className="mt-4 min-h-11">
            <Plus size={16} /> Ghi chi tiêu
          </Button>
        </div>
      ) : (
        groupsToShow.map(({ date, items, out, open }, i) => (
          <Fragment key={date}>
            {out && i === firstOut && (
              <button
                type="button"
                aria-expanded={outsideOpenNow}
                onClick={() => setOutsideToggle(!outsideOpenNow)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-card border bg-white px-4 py-2.5 text-left text-sm"
              >
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className={`transition-transform ${outsideOpenNow ? 'rotate-180' : ''}`}
                  />
                  {/* By DATE (#61) — not the "Ngoài kế hoạch" group, which leaves fixed costs
                      out (review PR #70): a different name for a different set. */}
                  Ngoài ngày chuyến đi
                  <span className="text-xs font-normal text-slate-500">{outsideCount} khoản</span>
                </span>
                <span className="font-semibold text-slate-700 tabular-nums">
                  {formatVnd(outsideTotal)}
                </span>
              </button>
            )}
            {(!out || outsideOpenNow) && (
              <section className="overflow-hidden rounded-card border bg-white">
                <button
                  type="button"
                  aria-expanded={open}
                  // Only while the day's rows are rendered: a folded day has no panel to
                  // point at (review PR #70) — same as the report's day rows.
                  aria-controls={open ? `day-${date}` : undefined}
                  data-day={date}
                  onClick={() => toggleDay(date, !open)}
                  className="flex w-full items-center justify-between gap-2 border-b bg-slate-50 px-4 py-2.5 text-left"
                >
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={`transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                    {weekdayVi(date)}, {formatDayMonth(date)}
                    <span className="text-xs font-normal text-slate-500">
                      {items.length > 0 ? `${items.length} khoản` : 'Chưa có khoản chi'}
                    </span>
                    {/* Issue #61: an entry dated outside the trip range says so on its group. */}
                    {out && (
                      <Chip tone="amber">
                        <TriangleAlert size={12} aria-hidden="true" />
                        Ngoài ngày chuyến đi
                      </Chip>
                    )}
                  </span>
                  <span className="text-sm font-semibold text-slate-700 tabular-nums">
                    {formatVnd(sumExpenses(items))}
                  </span>
                </button>
                {open && items.length === 0 && (
                  <div
                    id={`day-${date}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-slate-500"
                  >
                    Chưa có khoản chi hôm nay
                    <Button onClick={() => onAdd(date)} className="min-h-11">
                      <Plus size={16} /> Thêm chi tiêu
                    </Button>
                  </div>
                )}
                {open && items.length > 0 && (
                  <ul id={`day-${date}`} className="divide-y">
                    {items.map((e) => {
                      const category = knownCategory(e.category);
                      const Icon = EXPENSE_CATEGORY_ICON[category];
                      return (
                        <li
                          key={e.id}
                          data-reveal-id={e.id}
                          className="flex items-center gap-3 px-4 py-2.5"
                        >
                          {/* Category icon cell (UI-6 mockup): one tinted square per row — scannable
                      at a glance, and it replaces both responsive text chips (the B19 squeeze
                      is gone with them). The category still appears as TEXT in the meta line
                      whenever the title is a note — an icon alone is not self-explanatory. */}
                          <span
                            aria-hidden="true"
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${CATEGORY_CHIP[category]}`}
                          >
                            <Icon size={16} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              data-testid="expense-title"
                              className="line-clamp-3 text-sm font-medium break-words sm:line-clamp-2"
                              title={e.note || undefined}
                            >
                              {e.note || EXPENSE_CATEGORY_LABEL[category]}
                            </p>
                            <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              {e.note && `${EXPENSE_CATEGORY_LABEL[category]} · `}
                              {paymentMethodLabel(e.paymentMethod)}
                              {/* Settled ahead (mockup expense-groups §3): not in "Phát sinh mỗi ngày". */}
                              {isFixed(e) && (
                                <Chip tone="slate" className="px-1.5 py-0 text-caption">
                                  <Pin size={11} aria-hidden="true" />
                                  Cố định
                                </Chip>
                              )}
                              {e.source === 'import' && (
                                <Chip tone="slate" className="px-1.5 py-0 text-caption">
                                  từ file
                                </Chip>
                              )}
                              {/* Paid once, used over several days (mockup booking-rental-split
                            §3, list option A): the row stays the payment, the chip says how
                            the report and "Hôm nay" spread it. */}
                              {e.spreadDays !== undefined && e.spreadDays > 1 && (
                                <Chip
                                  tone="brand"
                                  className="px-1.5 py-0 text-caption tabular-nums"
                                >
                                  Chia {e.spreadDays} {unitOf(e)} ·{' '}
                                  {perDayText(e.amount, e.spreadDays, unitOf(e))}
                                </Chip>
                              )}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
                            {formatVnd(e.amount)}
                          </span>
                          <button
                            onClick={() => onEdit(e)}
                            aria-label="Sửa khoản chi"
                            // 36 px targets (were 27): thumb-sized without crowding the amount.
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-chip text-slate-500 hover:bg-slate-100 hover:text-slate-600"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            onClick={() => removeExpense(e)}
                            aria-label="Xóa khoản chi"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-chip text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </Fragment>
        ))
      )}

      {/* Inline add at the end of the list (owner decision, review round 5 — same pattern
          as the itinerary's bottom-of-day "+ Thêm hoạt động"): the speed dial is the
          quick-anything path, this is the contextual one. It also covers the sync-conflict
          case that used to need a fallback button (the dial hides then; this doesn't). */}
      {trip.expenses.length > 0 && (
        <button
          type="button"
          data-add-expense=""
          onClick={() => onAdd()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-btn border-2 border-dashed border-field py-3 text-sm font-medium text-slate-500 hover:border-brand-400 hover:text-brand-700"
        >
          <Plus size={16} />
          Ghi chi tiêu
        </button>
      )}
    </div>
  );
}
