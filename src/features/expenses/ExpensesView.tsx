import { BudgetReport } from './BudgetReport';
import { Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { CATEGORY_CHIP, EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from './categories';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { ConfirmDialog } from '../../components/Dialog';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import { sumExpenses } from '../../lib/todayLogic';
import { deleteExpense } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';
import { filterExpenses } from '../../lib/expenseStats';

const filterCls =
  'min-h-11 w-full min-w-0 truncate rounded-btn border border-field bg-white px-2 text-xs';

/**
 * Expenses tab: entries grouped by day (newest first) with per-day totals, edit and
 * delete. Offline-safe — everything is a pure trip mutation flowing into the sync queue.
 */
export function ExpensesView({
  trip,
  onAdd,
  onEdit,
}: {
  trip: Trip;
  onAdd: () => void;
  onEdit: (expense: Expense) => void;
}) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [catFilter, setCatFilter] = useState<ExpenseCategory | ''>('');
  const [payFilter, setPayFilter] = useState<PaymentMethod | ''>('');
  const [dateFilter, setDateFilter] = useState('');

  const filtering = Boolean(catFilter || payFilter || dateFilter);
  const sorted = filterExpenses(trip.expenses, {
    category: catFilter || undefined,
    paymentMethod: payFilter || undefined,
    date: dateFilter || undefined,
  }).sort((a, b) =>
    a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
  );
  const expenseDates = [...new Set(trip.expenses.map((e) => e.date))].sort();
  const clearFilters = () => {
    setCatFilter('');
    setPayFilter('');
    setDateFilter('');
  };
  const byDate = new Map<string, Expense[]>();
  for (const e of sorted) {
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }

  return (
    <div className="space-y-4">
      {/* The FAB is hidden on this tab, so the add button lives under the numbers (the
          empty state below has its own). */}
      <BudgetReport trip={trip} onAdd={trip.expenses.length > 0 ? onAdd : undefined} />

      {/* Shown whenever there ARE expenses — keyed on the filtered list, a filter with no
          match used to hide the bar and its own "Xóa lọc" button (no way back). */}
      {trip.expenses.length > 0 && (
        // B9: two equal columns that shrink with the screen (three were cut once text fields are 16 px on touch screens, #11) — the old scrolling row of
        // auto-width selects overflowed sideways at 360–390 px. Short default labels.
        <div className="grid grid-cols-2 gap-1.5" data-testid="expense-filters">
          <select
            aria-label="Lọc danh mục"
            className={filterCls}
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as ExpenseCategory | '')}
          >
            <option value="">Danh mục</option>
            {Object.entries(EXPENSE_CATEGORY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc thanh toán"
            className={filterCls}
            value={payFilter}
            onChange={(e) => setPayFilter(e.target.value as PaymentMethod | '')}
          >
            <option value="">Thanh toán</option>
            {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            aria-label="Lọc theo ngày"
            className={filterCls}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          >
            <option value="">Ngày</option>
            {expenseDates.map((d) => (
              <option key={d} value={d}>
                {weekdayVi(d)} {formatDayMonth(d)}
              </option>
            ))}
          </select>
          {filtering && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-11 rounded-btn px-2 text-sm font-medium text-brand-700"
            >
              Xóa lọc
            </button>
          )}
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
          <Button onClick={onAdd} className="mt-4 min-h-11">
            <Plus size={16} /> Ghi chi tiêu
          </Button>
        </div>
      ) : (
        [...byDate.entries()].map(([date, items]) => (
          <section key={date} className="overflow-hidden rounded-card border bg-white">
            <header className="flex items-center justify-between border-b bg-slate-50 px-4 py-2.5">
              <p className="text-sm font-medium">
                {weekdayVi(date)}, {formatDayMonth(date)}
              </p>
              <p className="text-sm font-semibold text-slate-700 tabular-nums">
                {formatVnd(sumExpenses(items))}
              </p>
            </header>
            <ul className="divide-y">
              {items.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                  {/* Category chip only when the title is a note: without one the title IS the
                      category ("Ăn uống" + chip "Ăn uống" said it twice). */}
                  {e.note && (
                    <span
                      className={`hidden shrink-0 rounded-chip px-2 py-1 text-xs font-medium sm:inline ${CATEGORY_CHIP[e.category]}`}
                    >
                      {EXPENSE_CATEGORY_LABEL[e.category]}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {/* B19: at 360 px the chip, amount and buttons left the name ~57 px, cut to
                        a few letters. Below `sm` the chip moves to the second line and the
                        name gets up to 3 lines (2 from `sm`). */}
                    <p
                      data-testid="expense-title"
                      className="line-clamp-3 text-sm font-medium break-words sm:line-clamp-2"
                      title={e.note || undefined}
                    >
                      {e.note || EXPENSE_CATEGORY_LABEL[e.category]}
                    </p>
                    <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      {e.note && (
                        <span
                          className={`rounded px-1.5 py-px text-caption font-medium sm:hidden ${CATEGORY_CHIP[e.category]}`}
                        >
                          {EXPENSE_CATEGORY_LABEL[e.category]}
                        </span>
                      )}
                      {PAYMENT_METHOD_LABEL[e.paymentMethod]}
                      {e.source === 'import' && (
                        <Chip tone="slate" className="px-1.5 py-0 text-caption">
                          từ file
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
                    onClick={() => setDeleting(e)}
                    aria-label="Xóa khoản chi"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-chip text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {deleting && (
        <ConfirmDialog
          open
          title="Xóa khoản chi?"
          message={`${formatVnd(deleting.amount)} — ${deleting.note || EXPENSE_CATEGORY_LABEL[deleting.category]} ngày ${formatDayMonth(deleting.date)}. Không khôi phục được.`}
          confirmLabel="Xóa"
          onConfirm={() => updateTrip(trip.id, (t) => deleteExpense(t, deleting.id))}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
