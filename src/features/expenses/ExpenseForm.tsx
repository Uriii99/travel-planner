import { useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { Dialog } from '../../components/Dialog';
import { MoneyInput } from '../../components/MoneyInput';
import { OutsideRangeNote } from '../../components/OutsideRangeNote';
import { pickerCls } from '../../components/ui';
import { addDays, formatDayMonth, todayInVietnam } from '../../lib/dates';
import { isOutsideTrip } from '../../lib/tripRange';
import { formatVnd, readMoney } from '../../lib/money';
import { useTimeFields } from '../../lib/useTimeFields';
import { findLikelyDuplicate, type DuplicateHit } from '../../lib/expenseDuplicate';
import { ExpenseTwinDialog } from './DuplicateExpenseDialog';
import { showToast } from '../../store/toast';
import { addExpense, deleteExpense, roomFor, updateExpense } from '../../store/tripOps';
import { isValidDate } from '../../types/tripSchema';
import { LIMITS } from '../../types/limits';
import { perDayText, spreadUnitOf } from '../bookings/bookingExpense';
import { isFixed } from '../../lib/expenseGroups';
import { bookingSpreadDays } from '../../lib/bookingSpread';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_ICON,
  EXPENSE_CATEGORY_LABEL,
  knownCategory,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
} from './categories';
import { useTrips } from '../../store/trips';
import { rememberedMethod, rememberMethod } from './paymentMemory';
import type { Expense, ExpenseCategory, PaymentMethod, Trip } from '../../types/trip';

export type ExpensePrefill = {
  activityId?: string;
  category?: ExpenseCategory;
  /** Day a quick entry starts on (a day's own "+ Thêm chi tiêu"); default today. */
  date?: string;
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
  addAction,
  onAdded,
}: {
  trip: Trip;
  prefill: ExpensePrefill;
  onClose: () => void;
  /** Toast action after a quick-ADD (speed-dial flow B): "Xem" shows the item — jumping
   *  tabs only if needed — and receives the new expense's id to scroll + flash its row. */
  addAction?: { label: string; onClick: (expenseId: string) => void };
  /** Fired with the new id right after a successful quick-ADD — TripPage auto-reveals the
   *  row when it is already on screen (review round 5). Edits never fire it. */
  onAdded?: (expenseId: string) => void;
}) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const editing = prefill.edit;
  const [raw, setRaw] = useState(editing ? String(editing.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(
    editing?.category ?? prefill.category ?? 'food',
  );
  const [method, setMethod] = useState<PaymentMethod>(editing?.paymentMethod ?? rememberedMethod());
  const [date, setDate] = useState(editing?.date ?? prefill.date ?? todayInVietnam());
  const [note, setNote] = useState(editing?.note ?? '');
  const linked = editing?.bookingId
    ? trip.bookings.find((b) => b.id === editing.bookingId)
    : undefined;
  // "Chia đều cho N ngày" (mockup booking-rental-split §2): one payment the report and
  // "Hôm nay" spread over N days from the entry's date. 1 = not spread (stored as absent).
  // A legacy linked entry (logged before spreading, no flag yet) starts at its booking's
  // split — saving stores the flag, after which a missing spread means "off by hand"
  // (followsBooking), so a plain note edit must not turn the split off (review PR #70).
  const [spread, setSpread] = useState(() =>
    String(
      editing?.spreadDays ??
        (linked && editing?.fixed === undefined ? (bookingSpreadDays(linked) ?? 1) : 1),
    ),
  );
  // "đêm" for a hotel booking or an unlinked stay, "ngày" otherwise (decision #8).
  const unit = spreadUnitOf({ category, bookingId: editing?.bookingId }, trip.bookings);
  // "Khoản cố định" (mockup expense-groups §4): left out of "Phát sinh mỗi ngày". An entry
  // logged from a booking comes ticked; a hand entry starts unticked.
  const [fixed, setFixed] = useState(editing ? isFixed(editing) : false);

  const { amount } = readMoney(raw);
  // Mirror the server schema exactly — a bad value here bricks sync for the whole trip
  // because the server 400s it forever (review phase-3 1.1).
  const dateOk = isValidDate(date);
  // A new entry needs room under the schema cap (see roomFor); edits never grow the list.
  const full = !editing && roomFor.expenses(trip) === 0;
  const spreadDays = /^\d{1,2}$/.test(spread.trim()) ? Number(spread.trim()) : NaN;
  const spreadOk = spreadDays >= 1 && spreadDays <= LIMITS.spreadDays;
  const canSave = amount !== null && amount > 0 && dateOk && spreadOk && !full;

  const times = useTimeFields();
  // Issue #108: a likely twin of an entry already recorded (or of a planned cost) asks
  // first — new entries only; "Tiếp tục ghi" runs the very same save as before.
  const [twin, setTwin] = useState<DuplicateHit | null>(null);
  const save = () => {
    if (!canSave || times.blockSave()) return;
    const hit = editing
      ? null
      : findLikelyDuplicate(trip, { date, amount, category, activityId: prefill.activityId });
    if (hit) setTwin(hit);
    else commit();
  };
  const commit = () => {
    if (!canSave) return;
    try {
      // A new entry, or a method changed by hand: that is the "last hand-logged" one. Saving
      // an edit unchanged (e.g. "Sửa" on a booking's entry, whose method came from the
      // booking) must not make it the default for the next quick expense (review PR #82).
      if (!editing || method !== editing.paymentMethod) rememberMethod(method);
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
      spreadDays: spreadDays >= 2 ? spreadDays : undefined,
      // Unticked on a linked entry must be stored: without a flag, the link reads as fixed.
      fixed: fixed ? true : editing?.bookingId ? false : undefined,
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
        showToast(
          `Đã ghi ${formatVnd(amount)}`,
          () => {
            updateTrip(trip.id, (t) => deleteExpense(t, id));
          },
          addAction && { label: addAction.label, onClick: () => addAction.onClick(id) },
        );
      if (id) onAdded?.(id);
    }
    onClose();
  };

  const form = (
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
          className="mt-1 w-full rounded-btn border border-field px-3 py-3 text-lg font-semibold outline-none focus:border-brand-500"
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
                aria-pressed={knownCategory(category) === c}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${pickerCls(
                  knownCategory(category) === c,
                )}`}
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
              className={`min-h-10 text-sm ${pickerCls(method === m)}`}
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
              onValidityChange={times.track('exp-date')}
              onChange={setDate}
              className={`mt-1 w-full rounded-btn border px-3 py-2.5 text-sm outline-none focus:border-brand-500 ${dateOk ? 'border-field' : 'border-red-400'}`}
            />
            {!dateOk && (
              <p className="mt-0.5 text-xs font-medium text-red-600">Ngày không hợp lệ</p>
            )}
            <OutsideRangeNote trip={trip} date={date} />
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
              className="mt-1 w-full rounded-btn border border-field px-3 py-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="text-sm font-medium" htmlFor="exp-spread">
            Chia đều cho
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              id="exp-spread"
              inputMode="numeric"
              value={spread}
              maxLength={2}
              onChange={(e) => setSpread(e.target.value)}
              aria-describedby="exp-spread-hint"
              aria-invalid={!spreadOk}
              className={`w-20 rounded-btn border px-3 py-2.5 text-center text-sm tabular-nums outline-none focus:border-brand-500 ${spreadOk ? 'border-field' : 'border-red-400'}`}
            />
            <span className="text-sm text-slate-600">{unit}</span>
          </div>
          <p
            id="exp-spread-hint"
            className={`mt-0.5 text-xs ${spreadOk ? 'text-slate-500' : 'font-medium text-red-600'}`}
          >
            {!spreadOk
              ? `Từ 1 đến ${LIMITS.spreadDays} ${unit}`
              : spreadDays >= 2 && dateOk
                ? `${formatDayMonth(date)}–${formatDayMonth(addDays(date, spreadDays - 1))}${
                    amount ? ` · ${perDayText(amount, spreadDays, unit)}` : ''
                  }${
                    // Days past the return are outside the trip (review PR #64).
                    addDays(date, spreadDays - 1) > trip.endDate
                      ? ` · quá ngày về ${formatDayMonth(trip.endDate)}`
                      : ''
                  }`
                : 'Trả một lần cho nhiều ngày (khách sạn, thuê xe) — báo cáo chia đều theo ngày.'}
          </p>
        </div>

        <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 rounded-btn py-1.5">
          <input
            type="checkbox"
            checked={fixed}
            onChange={(e) => setFixed(e.target.checked)}
            aria-describedby="exp-fixed-hint"
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
          />
          <span>
            <span className="block text-sm font-medium">Khoản cố định</span>
            <span id="exp-fixed-hint" className="block text-xs text-slate-500">
              Không tính vào “Phát sinh mỗi ngày”.{' '}
              {fixed
                ? editing?.bookingId
                  ? 'Khoản ghi từ Đặt chỗ được tick sẵn.'
                  : ''
                : `Không tick: khoản này thuộc nhóm ${
                    dateOk && isOutsideTrip(trip, date)
                      ? `Ngoài kế hoạch vì ngày ${date < trip.startDate ? 'trước' : 'sau'} chuyến`
                      : 'Phát sinh'
                  }.`}
            </span>
          </span>
        </label>

        {/* Review PR #64: the next price / date / type edit of the booking moves the fields
            here that still hold the booking's value; a field edited by hand is kept
            (followsBooking) — say so before the user relies on it. */}
        {linked && (
          <p className="mt-3 rounded-btn bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Khoản này đi theo đặt chỗ “{linked.title}”: sửa giá, ngày hoặc loại của đặt chỗ sẽ cập
            nhật lại số tiền, ngày, danh mục và số ngày chia ở đây — trừ ô bạn đã tự sửa.
          </p>
        )}

        {full && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            Kế hoạch đã có tối đa số khoản chi — xóa bớt khoản cũ để ghi thêm.
          </p>
        )}
        {/* Save stays docked at the bottom of the sheet even when the keyboard shrinks it. */}
        <div className="sticky -bottom-4 -mx-5 mt-4 border-t border-slate-100 bg-white px-5 pt-3 pb-4">
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="min-h-12 w-full rounded-btn bg-brand-400 text-base font-semibold text-brand-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-700 active:bg-brand-500 disabled:opacity-40"
          >
            {editing ? 'Lưu thay đổi' : 'Ghi lại'}
          </button>
        </div>
      </div>
    </Dialog>
  );
  return (
    <>
      {form}
      {twin && (
        <ExpenseTwinDialog
          trip={trip}
          hit={twin}
          onContinue={commit}
          onClose={() => setTwin(null)}
        />
      )}
    </>
  );
}
