import { useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { Dialog } from '../../components/Dialog';
import { MoneyInput } from '../../components/MoneyInput';
import { todayInVietnam } from '../../lib/dates';
import { formatVnd, readMoney } from '../../lib/money';
import { showToast } from '../../store/toast';
import { addExpense, deleteExpense, roomFor, updateExpense } from '../../store/tripOps';
import { isValidDate } from '../../types/tripSchema';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_ICON,
  EXPENSE_CATEGORY_LABEL,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
} from './categories';
import { useTrips } from '../../store/trips';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';

/** Payment method of the previous entry — one less tap when logging a string of cash spends. */
const METHOD_KEY = 'travel-planner:last-payment-method';
const rememberedMethod = (): PaymentMethod => {
  try {
    const v = localStorage.getItem(METHOD_KEY);
    return v === 'transfer' || v === 'card' ? v : 'cash';
  } catch {
    return 'cash';
  }
};

export type ExpensePrefill = {
  activityId?: string;
  category?: ExpenseCategory;
  edit?: Expense;
};

/**
 * Bottom-sheet quick expense form, sized for one thumb on a phone. The amount field
 * understands Vietnamese shorthand via parseVnd and shows the parsed value live so a
 * mistyped "1tr2" never silently becomes the wrong number.
 */
export function ExpenseForm({
  trip,
  prefill,
  onClose,
}: {
  trip: Trip;
  prefill: ExpensePrefill;
  onClose: () => void;
}) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const editing = prefill.edit;
  const [raw, setRaw] = useState(editing ? String(editing.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(
    editing?.category ?? prefill.category ?? 'food',
  );
  const [method, setMethod] = useState<PaymentMethod>(editing?.paymentMethod ?? rememberedMethod());
  const [date, setDate] = useState(editing?.date ?? todayInVietnam());
  const [note, setNote] = useState(editing?.note ?? '');

  const { amount } = readMoney(raw);
  // Mirror the server schema exactly — a bad value here bricks sync for the whole trip
  // because the server 400s it forever (review phase-3 1.1).
  const dateOk = isValidDate(date);
  // A new entry needs room under the schema cap (see roomFor); edits never grow the list.
  const full = !editing && roomFor.expenses(trip) === 0;
  const canSave = amount !== null && amount > 0 && dateOk && !full;

  const save = () => {
    if (!canSave) return;
    try {
      localStorage.setItem(METHOD_KEY, method);
    } catch {
      /* private mode: remembering is a nicety */
    }
    const input = {
      date,
      amount,
      category,
      paymentMethod: method,
      note: note.trim() || undefined,
      activityId: editing?.activityId ?? prefill.activityId,
    };
    if (editing) {
      updateTrip(trip.id, (t) => updateExpense(t, editing.id, input));
    } else {
      // The updater runs synchronously, so the new id is known right after the call.
      let addedId: string | undefined;
      updateTrip(trip.id, (t) => {
        const next = addExpense(t, input);
        if (next !== t) addedId = next.expenses[next.expenses.length - 1]!.id;
        return next;
      });
      const id = addedId;
      // Spec §1.2 rule 5: undo beats asking first.
      if (id)
        showToast(`Đã ghi ${formatVnd(amount)}`, () => {
          updateTrip(trip.id, (t) => deleteExpense(t, id));
        });
    }
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={editing ? 'Sửa khoản chi' : 'Ghi chi tiêu'}>
      <div className="pt-1">
        <label className="block text-sm font-medium" htmlFor="exp-amount">
          Số tiền
        </label>
        <MoneyInput
          id="exp-amount"
          autoFocus
          large
          positive
          value={raw}
          onChange={setRaw}
          onEnter={save}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-lg font-semibold outline-none focus:border-brand-500"
        />

        <p className="mt-1 text-sm font-medium" id="exp-cat-label">
          Danh mục
        </p>
        <div className="mt-1 grid grid-cols-3 gap-1.5" role="group" aria-labelledby="exp-cat-label">
          {EXPENSE_CATEGORIES.map((c) => {
            const Icon = EXPENSE_CATEGORY_ICON[c];
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                aria-pressed={category === c}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                  category === c
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
                }`}
              >
                <Icon size={20} aria-hidden="true" />
                {EXPENSE_CATEGORY_LABEL[c]}
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-sm font-medium">Thanh toán</p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              aria-pressed={method === m}
              className={`min-h-10 rounded-xl border text-sm font-medium ${
                method === m
                  ? 'border-slate-700 bg-slate-700 text-white'
                  : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
              }`}
            >
              {PAYMENT_METHOD_LABEL[m]}
            </button>
          ))}
        </div>

        {/* Issue #11: stacked on phones — the two-column row squeezed the labels into two
            lines on top of the fields. */}
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-2">
          <div className="sm:flex-1">
            <label className="text-sm font-medium" htmlFor="exp-date">
              Ngày
            </label>
            <DateInput
              id="exp-date"
              value={date}
              onChange={setDate}
              className={`mt-1 w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-brand-500 ${dateOk ? 'border-slate-300' : 'border-red-400'}`}
            />
            {!dateOk && (
              <p className="mt-0.5 text-xs font-medium text-red-600">Ngày không hợp lệ</p>
            )}
          </div>
          <div className="sm:flex-[2]">
            <label className="text-sm font-medium" htmlFor="exp-note">
              Ghi chú
            </label>
            <input
              id="exp-note"
              value={note}
              maxLength={2000}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tuỳ chọn — vd bún chả Obama"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {full && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            Chuyến đi đã có tối đa số khoản chi — xóa bớt khoản cũ để ghi thêm.
          </p>
        )}
        {/* Save stays docked at the bottom of the sheet even when the keyboard shrinks it. */}
        <div className="sticky -bottom-4 -mx-5 mt-4 border-t border-slate-100 bg-white px-5 pt-3 pb-4">
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="min-h-12 w-full rounded-xl bg-brand-600 text-base font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 active:bg-brand-700 disabled:opacity-40"
          >
            {editing ? 'Lưu thay đổi' : 'Ghi lại'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
