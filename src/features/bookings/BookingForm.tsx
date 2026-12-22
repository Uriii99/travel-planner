import { useState, type ReactNode } from 'react';
import { Dialog, labelCls } from '../../components/Dialog';
import { normName, useDuplicateConfirm } from '../../components/useDuplicateConfirm';
import { btnPrimary, INPUT_CLS, pickerCls } from '../../components/ui';
import { DateInput } from '../../components/DateInput';
import { MoneyInput } from '../../components/MoneyInput';
import { OutsideRangeNote } from '../../components/OutsideRangeNote';
import { TimeInput } from '../../components/TimeInput';
import { useTimeFields } from '../../lib/useTimeFields';
import { joinDateTime } from '../../lib/time';
import {
  bookingDays,
  bookingExpenseFields,
  bookingSpreadDays,
  followsBooking,
  isStayLike,
} from '../../lib/bookingSpread';
import { addDays, formatDayMonth, isValidDate, weekdayVi } from '../../lib/dates';
import { readMoney } from '../../lib/money';
import { PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from '../expenses/categories';
import { bookingSpreadUnit, perDayText } from './bookingExpense';
import type { Booking, Expense, Trip } from '../../types/trip';
import { PlaceField } from '../itinerary/PlaceField';
import {
  BOOKING_TYPES,
  BOOKING_TYPE_LABEL,
  bookingWords,
  toBookingInput,
  validateBooking,
  type BookingFormValues,
} from './bookingTypes';

/**
 * Booking create/edit dialog. Times are datetime-local Vietnam wall-clock — the same
 * convention used everywhere else in the trip (no offset stored).
 */
export function BookingForm({
  trip,
  initial,
  onSave,
  onClose,
}: {
  trip: Trip;
  initial?: Booking;
  onSave: (input: Omit<Booking, 'id'>) => void;
  onClose: () => void;
}) {
  const [v, setV] = useState<BookingFormValues>(() => ({
    type: initial?.type ?? 'flight',
    title: initial?.title ?? '',
    start: initial?.start ?? `${trip.startDate}T08:00`,
    end: initial?.end ?? '',
    code: initial?.code ?? '',
    cost: initial?.cost != null ? String(initial.cost) : '',
    // A new booking starts with no method: the expense falls back to the last one (#79).
    payment: initial?.payment ?? null,
    note: initial?.note ?? '',
    place: initial?.place ?? null,
  }));
  const [touched, setTouched] = useState(false);
  const set = (patch: Partial<BookingFormValues>) => setV((prev) => ({ ...prev, ...patch }));

  const error = validateBooking(v);
  const words = bookingWords(v.type);
  // A stay / rental's price will be spread over its nights / days once logged as an
  // expense (mockup booking-rental-split §1): say how, under the price. Only where an
  // expense is or can be involved — a new booking ("Ghi chi" is offered after saving) or
  // one already logged; editing an unlogged one spreads nothing (review PR #64).
  const linked = initial && trip.expenses.find((e) => e.bookingId === initial.id);
  const logged = !initial || !!linked;
  // Editing a logged booking: an entry field set by hand stays as it is (updateBooking),
  // so the hint reads what will really be saved, not the booking's own numbers (review PR #64).
  const was = initial && bookingExpenseFields(initial);
  const kept = <K extends 'amount' | 'date' | 'category' | 'spreadDays'>(
    k: K,
    next: Expense[K],
  ): Expense[K] => (linked && was && !followsBooking(linked, was, k) ? linked[k] : next);
  const fromBooking = bookingSpreadDays({ type: v.type, start: v.start, end: v.end || undefined });
  const spreadDays = logged ? kept('spreadDays', fromBooking) : undefined;
  const typed = v.cost.trim() ? readMoney(v.cost).amount : null;
  const costValue = typed ? kept('amount', typed) : null;
  const from = kept('date', v.start.slice(0, 10));
  // Unit by the booking's type, like the expense list's chip (decision #8).
  const unit = bookingSpreadUnit(v.type);
  const spreadHint =
    spreadDays && costValue
      ? // A new booking has no expense yet — "Ghi chi" is offered after saving (review PR #64).
        `${initial ? 'Chia' : 'Khi ghi chi, sẽ chia'} ${spreadDays} ${unit} (${formatDayMonth(from)}–${formatDayMonth(
          addDays(from, spreadDays - 1),
        )}) · ${perDayText(costValue, spreadDays, unit)}${
          // Longer than the cap: say so instead of capping silently (review PR #64).
          spreadDays === fromBooking &&
          bookingDays({ type: v.type, start: v.start, end: v.end || undefined }) > spreadDays
            ? ` · chỉ chia tối đa ${spreadDays} ${unit}`
            : ''
        }`
      : '';
  const near =
    trip.days.flatMap((d) => d.activities).find((a) => a.place)?.place ??
    trip.bookings.find((b) => b.place)?.place ??
    null;

  const times = useTimeFields();
  const { guard, dialog: dupDialog } = useDuplicateConfirm({
    noun: 'đặt chỗ',
    where: 'trong danh sách đặt chỗ',
  });
  const save = () => {
    setTouched(true);
    if (times.blockSave()) return; // an unfinished time must not save the old one
    if (error) return;
    const input = toBookingInput(v);
    // Two bookings with the exact same title are nearly always a double-tap slip (round-
    // trip legs get distinct names in practice). Edits skip the guard — the title is
    // SUPPOSED to still match the booking being edited.
    guard(
      !initial && trip.bookings.some((b) => normName(b.title) === normName(input.title)),
      input.title,
      () => {
        onSave(input);
        onClose();
      },
      // Clear only the title — dates/type/place the user picked are probably still right.
      // Hủy is not a failed save: no red "missing title" right away, and the caret goes
      // back to the emptied field once the confirm is gone (review UI-6 round 6).
      () => {
        set({ title: '' });
        setTouched(false);
        setTimeout(() => document.getElementById('bk-title')?.focus(), 0);
      },
    );
  };

  return (
    <>
      <Dialog open onClose={onClose} title={initial ? 'Sửa đặt chỗ' : 'Thêm đặt chỗ'}>
        <div className="space-y-3 px-5 pt-1 pb-5">
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Loại đặt chỗ">
            {BOOKING_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => set({ type: t })}
                aria-pressed={v.type === t}
                className={`min-h-11 whitespace-nowrap px-2 text-sm ${pickerCls(v.type === t)}`}
              >
                {BOOKING_TYPE_LABEL[t]}
              </button>
            ))}
          </div>

          <div>
            <label className={labelCls} htmlFor="bk-title">
              Tên <span className="font-normal text-slate-500">(vd VN245 HN–Đà Nẵng)</span>
            </label>
            <input
              id="bk-title"
              autoFocus
              data-autofocus
              className={INPUT_CLS}
              value={v.title}
              maxLength={500}
              onChange={(e) => set({ title: e.target.value })}
            />
          </div>

          {/* Issue #5: date (dd/mm/yyyy) + 24 h time instead of datetime-local, whose time
            part follows the browser locale (6:30 AM/PM) — a flight time is exactly where
            an AM/PM slip costs the most. Stored value unchanged: "YYYY-MM-DDTHH:MM". */}
          <div>
            <DateLabel id="bk-start-label" date={v.start.slice(0, 10)}>
              {words.start}
            </DateLabel>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <DateInput
                  id="bk-start"
                  aria-label={`${words.start} — ngày`}
                  value={v.start.slice(0, 10)}
                  onValidityChange={times.track('bk-start')}
                  onChange={(d) => set({ start: joinDateTime(d, v.start.slice(11, 16)) })}
                  className={INPUT_CLS}
                />
              </div>
              <div className="w-28 shrink-0">
                <TimeInput
                  id="bk-start-time"
                  onValidityChange={times.track('bk-start-time')}
                  aria-label={`${words.start} — giờ`}
                  pickerTitle={`Giờ ${words.start.toLowerCase()}`}
                  value={v.start.slice(11, 16)}
                  onChange={(t) =>
                    set({ start: joinDateTime(v.start.slice(0, 10) || trip.startDate, t) })
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <OutsideRangeNote trip={trip} date={v.start.slice(0, 10)} />
          </div>
          <div>
            <DateLabel date={v.end.slice(0, 10)}>
              {words.end} <span className="font-normal text-slate-500">(tuỳ chọn)</span>
            </DateLabel>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <DateInput
                  id="bk-end"
                  aria-label={`${words.end} — ngày`}
                  value={v.end.slice(0, 10)}
                  min={v.start.slice(0, 10) || undefined}
                  allowEmpty
                  onValidityChange={times.track('bk-end')}
                  onChange={(d) => set({ end: joinDateTime(d, v.end.slice(11, 16)) })}
                  className={INPUT_CLS}
                />
              </div>
              <div className="w-28 shrink-0">
                <TimeInput
                  id="bk-end-time"
                  onValidityChange={times.track('bk-end-time')}
                  aria-label={`${words.end} — giờ`}
                  pickerTitle={`Giờ ${words.end.toLowerCase()}`}
                  value={v.end.slice(11, 16)}
                  onChange={(t) =>
                    set({
                      // A time with no date yet lands on the departure day.
                      end: t ? joinDateTime(v.end.slice(0, 10) || v.start.slice(0, 10), t) : '',
                    })
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>
            {/* A ride counts on its departure day only (bookingDates): an overnight flight
                landing after the trip is not "outside" — so no note on its arrival (PR #60
                review). A hotel's check-out (a rental's return) day does count. */}
            <OutsideRangeNote trip={trip} date={isStayLike(v.type) ? v.end.slice(0, 10) : ''} />
          </div>

          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <label className={labelCls} htmlFor="bk-code">
                {words.code} <span className="font-normal text-slate-500">(tuỳ chọn)</span>
              </label>
              <input
                id="bk-code"
                className={`${INPUT_CLS} font-mono`}
                value={v.code}
                maxLength={100}
                placeholder="vd 7KLM2P"
                autoCapitalize="characters"
                onChange={(e) => set({ code: e.target.value })}
              />
            </div>
            <div className="min-w-0 flex-1">
              <label className={labelCls} htmlFor="bk-cost">
                {words.cost} <span className="font-normal text-slate-500">(tuỳ chọn)</span>
              </label>
              <MoneyInput
                id="bk-cost"
                className={INPUT_CLS}
                value={v.cost}
                placeholder="vd 1tr5"
                errorText="Chưa hiểu giá — thử 1tr5, 850k"
                onChange={(cost) => set({ cost })}
              />
            </div>
          </div>

          {spreadHint && (
            <p className="-mt-2 text-xs text-slate-500 tabular-nums" data-testid="spread-hint">
              {spreadHint}
            </p>
          )}

          {/* Same test as toBookingInput keeps the method by: a price that reads as more
              than 0 — "0" or an unreadable price would show a choice that is then dropped. */}
          {typed ? (
            <div role="group" aria-labelledby="bk-pay-label">
              <p id="bk-pay-label" className={labelCls}>
                Thanh toán bằng <span className="font-normal text-slate-500">(tuỳ chọn)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={v.payment === m}
                    onClick={() => set({ payment: v.payment === m ? null : m })}
                    className={`min-h-11 px-3 text-sm ${pickerCls(v.payment === m)}`}
                  >
                    {PAYMENT_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <span className={labelCls}>
              {words.place} <span className="font-normal text-slate-500">(tuỳ chọn)</span>
            </span>
            <PlaceField
              value={v.place}
              onChange={(place) => set({ place })}
              fallbackName={v.title.trim() || 'Địa điểm đặt chỗ'}
              near={near}
              hideLabel
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="bk-note">
              Ghi chú <span className="font-normal text-slate-500">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-note"
              className={INPUT_CLS}
              value={v.note}
              maxLength={5000}
              onChange={(e) => set({ note: e.target.value })}
            />
          </div>

          {touched && error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <button className={`${btnPrimary} min-h-12 w-full`} onClick={save}>
            {initial ? 'Lưu thay đổi' : 'Thêm'}
          </button>
        </div>
      </Dialog>
      {dupDialog}
    </>
  );
}

/**
 * A date field's label with the date's weekday at its right (issue #107). Beside the date
 * field the weekday took the room the date text needs on a phone: on a Sunday ("Chủ nhật")
 * the field showed "20/12/202". Up here it costs no width, and the day–weekday check at a
 * glance (why the form shows it) stays.
 */
function DateLabel({ id, date, children }: { id?: string; date: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className={labelCls} id={id}>
        {children}
      </span>
      {isValidDate(date) && <span className="text-xs text-slate-500">{weekdayVi(date)}</span>}
    </div>
  );
}
