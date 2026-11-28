import { Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/Dialog';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import { sumExpenses } from '../../lib/todayLogic';
import { deleteExpense } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';

const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  food: 'Ăn uống',
  transport: 'Di chuyển',
  stay: 'Lưu trú',
  ticket: 'Vé tham quan',
  shopping: 'Mua sắm',
  other: 'Khác',
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  transfer: 'Chuyển khoản',
  card: 'Thẻ',
};

const CATEGORY_CHIP: Record<ExpenseCategory, string> = {
  food: 'bg-orange-100 text-orange-700',
  transport: 'bg-violet-100 text-violet-700',
  stay: 'bg-emerald-100 text-emerald-700',
  ticket: 'bg-sky-100 text-sky-700',
  shopping: 'bg-pink-100 text-pink-700',
  other: 'bg-slate-200 text-slate-600',
};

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

  const sorted = [...trip.expenses].sort((a, b) =>
    a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date),
  );
  const byDate = new Map<string, Expense[]>();
  for (const e of sorted) {
    const list = byDate.get(e.date) ?? [];
    list.push(e);
    byDate.set(e.date, list);
  }
  const total = sumExpenses(trip.expenses);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-4 text-white">
        <p className="text-sm opacity-90">Tổng chi chuyến đi</p>
        <p className="mt-0.5 text-2xl font-bold">{formatVnd(total)}</p>
        {trip.budget != null && trip.budget > 0 && (
          <p className="mt-1 text-sm opacity-90">
            Ngân sách {formatVnd(trip.budget)} · {spent_over(total, trip.budget)}
          </p>
        )}
      </section>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 py-10 text-center">
          <Wallet size={28} className="mx-auto text-slate-300" />
          <p className="mt-2 font-medium text-slate-600">Chưa có khoản chi nào</p>
          <p className="mt-1 text-sm text-slate-500">
            Bấm "+ Chi tiêu" để ghi khoản đầu tiên — mất chưa tới 10 giây.
          </p>
          <button
            onClick={onAdd}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white"
          >
            <Plus size={16} /> Chi tiêu
          </button>
        </div>
      ) : (
        [...byDate.entries()].map(([date, items]) => (
          <section key={date} className="overflow-hidden rounded-2xl border bg-white">
            <header className="flex items-center justify-between border-b bg-slate-50 px-4 py-2.5">
              <p className="text-sm font-medium">
                {weekdayVi(date)}, {formatDayMonth(date)}
              </p>
              <p className="text-sm font-semibold text-slate-700">
                {formatVnd(sumExpenses(items))}
              </p>
            </header>
            <ul className="divide-y">
              {items.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span
                    className={`rounded-lg px-2 py-1 text-xs font-medium ${CATEGORY_CHIP[e.category]}`}
                  >
                    {EXPENSE_CATEGORY_LABEL[e.category]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {e.note || EXPENSE_CATEGORY_LABEL[e.category]}
                    </p>
                    <p className="text-xs text-slate-400">{METHOD_LABEL[e.paymentMethod]}</p>
                  </div>
                  <span className="text-sm font-semibold">{formatVnd(e.amount)}</span>
                  <button
                    onClick={() => onEdit(e)}
                    aria-label="Sửa khoản chi"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => setDeleting(e)}
                    aria-label="Xóa khoản chi"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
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

function spent_over(total: number, budget: number): string {
  const diff = budget - total;
  return diff >= 0 ? `còn lại ${formatVnd(diff)}` : `vượt ${formatVnd(-diff)}`;
}
