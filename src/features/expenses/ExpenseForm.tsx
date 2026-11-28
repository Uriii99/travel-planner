import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { todayInVietnam } from '../../lib/dates';
import { formatVnd, parseVnd } from '../../lib/money';
import { addExpense, updateExpense } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';

const CATEGORIES: { key: ExpenseCategory; label: string }[] = [
  { key: 'food', label: 'Ăn uống' },
  { key: 'transport', label: 'Di chuyển' },
  { key: 'stay', label: 'Lưu trú' },
  { key: 'ticket', label: 'Vé tham quan' },
  { key: 'shopping', label: 'Mua sắm' },
  { key: 'other', label: 'Khác' },
];

const METHODS: { key: PaymentMethod; label: string }[] = [
  { key: 'cash', label: 'Tiền mặt' },
  { key: 'transfer', label: 'Chuyển khoản' },
  { key: 'card', label: 'Thẻ' },
];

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
  const canSave = amount !== null && amount > 0;

  // Close on Escape — bottom sheet is modal enough for that.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    <div
      className="fixed inset-0 z-[1300] flex items-end justify-center bg-black/40 sm:items-center"
      role="dialog"
      aria-label="Ghi chi tiêu"
    >
      <button aria-label="Đóng" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-t-2xl bg-white p-4 pb-6 shadow-xl sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{editing ? 'Sửa khoản chi' : 'Ghi chi tiêu'}</h2>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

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
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-lg font-semibold outline-none focus:border-blue-500"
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
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => setCategory(c.key)}
              aria-pressed={category === c.key}
              className={`min-h-10 rounded-xl border text-sm font-medium ${
                category === c.key
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <p className="mt-3 text-sm font-medium">Thanh toán</p>
        <div className="mt-1 grid grid-cols-3 gap-1.5">
          {METHODS.map((m) => (
            <button
              key={m.key}
              onClick={() => setMethod(m.key)}
              aria-pressed={method === m.key}
              className={`min-h-10 rounded-xl border text-sm font-medium ${
                method === m.key
                  ? 'border-slate-700 bg-slate-700 text-white'
                  : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex gap-2">
          <div className="flex-1">
            <label className="text-sm font-medium" htmlFor="exp-date">
              Ngày
            </label>
            <input
              id="exp-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex-[2]">
            <label className="text-sm font-medium" htmlFor="exp-note">
              Ghi chú <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="exp-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="vd bún chả Obama"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <button
          onClick={save}
          disabled={!canSave}
          className="mt-4 min-h-12 w-full rounded-xl bg-blue-600 text-base font-semibold text-white active:bg-blue-700 disabled:opacity-40"
        >
          {editing ? 'Lưu thay đổi' : 'Ghi lại'}
        </button>
      </div>
    </div>
  );
}
