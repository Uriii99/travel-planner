import { useMemo, useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { Dialog } from '../../components/Dialog';
import { todayInVietnam } from '../../lib/dates';
import { formatVnd, parseVnd } from '../../lib/money';
import { addExpense, roomFor, updateExpense } from '../../store/tripOps';
import { isValidDate } from '../../types/tripSchema';
import {
  EXPENSE_CATEGORIES,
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

  const amount = useMemo(() => parseVnd(raw), [raw]);
  const invalid = raw.trim() !== '' && amount === null;
  // Mirror the server schema exactly — a bad value here bricks sync for the whole trip
  // because the server 400s it forever (review phase-3 1.1).
  const dateOk = isValidDate(date);
  // A new entry needs room under the schema cap (see roomFor); edits never grow the list.
  const full = !editing && roomFor.expenses(trip) === 0;
  const canSave = amount !== null && amount > 0 && amount <= 1e12 && dateOk && !full;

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
    updateTrip(trip.id, (t) =>
      editing ? updateExpense(t, editing.id, input) : addExpense(t, input),
    );
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={editing ? 'Sửa khoản chi' : 'Ghi chi tiêu'}>
      <div className="px-5 pb-5 pt-1">
        <label className="block text-sm font-medium" htmlFor="exp-amount">
          Số tiền
        </label>
        <input
          id="exp-amount"
          autoFocus
          inputMode="decimal"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canSave) save();
          }}
          placeholder="vd 50k, 1tr2, 150.000"
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-lg font-semibold outline-none focus:border-brand-500"
        />
        <p
          className={`mt-1 min-h-5 text-sm ${invalid ? 'font-medium text-red-600' : 'text-emerald-700'}`}
        >
          {invalid
            ? 'Chưa hiểu số tiền này — thử kiểu 50k, 1tr2, 150.000'
            : amount
              ? `= ${formatVnd(amount)}`
              : ' '}
        </p>

        <p className="mt-1 text-sm font-medium">Danh mục</p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`min-h-10 rounded-xl border text-sm font-medium ${
                category === c
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
              }`}
            >
              {EXPENSE_CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>

        <p className="mt-3 text-sm font-medium">Thanh toán</p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m}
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

        <div className="mt-3 flex gap-2">
          <div className="flex-1">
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
          <div className="flex-[2]">
            <label className="text-sm font-medium" htmlFor="exp-note">
              Ghi chú <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="exp-note"
              value={note}
              maxLength={2000}
              onChange={(e) => setNote(e.target.value)}
              placeholder="vd bún chả Obama"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {full && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            Chuyến đi đã có tối đa số khoản chi — xóa bớt khoản cũ để ghi thêm.
          </p>
        )}
        <button
          onClick={save}
          disabled={!canSave}
          className="mt-4 min-h-12 w-full rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700 disabled:opacity-40"
        >
          {editing ? 'Lưu thay đổi' : 'Ghi lại'}
        </button>
      </div>
    </Dialog>
  );
}
