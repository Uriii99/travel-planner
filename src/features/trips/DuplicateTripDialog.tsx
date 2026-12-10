import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { Dialog, labelCls } from '../../components/Dialog';
import { btnPrimary, btnSecondary, INPUT_CLS } from '../../components/ui';
import { addDays, daysBetween, formatDateRange } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import { bookingDates, bookingOutsideTrip } from '../../lib/tripRange';
import { useTimeFields } from '../../lib/useTimeFields';
import { validateTripInput } from '../../lib/tripValidation';
import { bookingLinkedExpenses, daysLostByShift, moveBookingDates } from '../../store/tripOps';
import type { Expense, Trip } from '../../types/trip';

const MODES = [
  {
    keep: false,
    title: 'Chỉ lấy làm mẫu',
    text: 'Giữ đặt chỗ và giá dự kiến. Không chép khoản chi, chuyến mới bắt đầu từ 0đ.',
  },
  {
    keep: true,
    title: 'Giữ các khoản đã ghi chi của đặt chỗ',
    text: 'Chép thêm khoản chi gắn với đặt chỗ. Khoản chi khác (ăn uống, mua sắm…) không chép.',
  },
];

const norm = (s: string) => s.trim().toLocaleLowerCase('vi');

/**
 * Nhân bản: pick the copy's dates and, when the trip has linked money, whether to keep it.
 * The plan days always move with the start date. Bookings and expenses keep their real
 * dates unless "dời cả đặt chỗ" is ticked, which moves them by the same number of days.
 * Shortening the range drops the days past the new end, and bookings past it show as
 * outside the plan — both are warned about.
 */
export function DuplicateTripDialog({
  trip,
  onClose,
  onConfirm,
}: {
  trip: Trip;
  onClose: () => void;
  onConfirm: (
    keepBookingExpenses: boolean,
    startDate: string,
    endDate: string,
    shift: boolean,
  ) => void;
}) {
  const [keep, setKeep] = useState(false);
  const [start, setStart] = useState(trip.startDate);
  const [end, setEnd] = useState(trip.endDate);
  // The trip's dates as this dialog last saw them. A sync may move the trip while the dialog
  // is open: then the copy follows the new dates, unless the user already chose their own.
  const [warned, setWarned] = useState(false);
  const [seen, setSeen] = useState({ startDate: trip.startDate, endDate: trip.endDate });
  const [userDates, setUserDates] = useState(false);
  if (seen.startDate !== trip.startDate || seen.endDate !== trip.endDate) {
    setSeen({ startDate: trip.startDate, endDate: trip.endDate });
    setWarned(false);
    if (!userDates) {
      setStart(trip.startDate);
      setEnd(trip.endDate);
    }
  }
  const [shiftBookings, setShiftBookings] = useState(false);
  const times = useTimeFields();
  const linked = bookingLinkedExpenses(trip);
  const linkedSum = linked.reduce((s, e) => s + e.amount, 0);
  const startMoved = start !== trip.startDate;
  const moved = startMoved || end !== trip.endDate;
  // Only bookings carry real dates into the copy: other expenses are never copied, and the
  // copied ones are linked to a booking (review PR #75).
  const hasDated = trip.bookings.length > 0;
  const offset = daysBetween(trip.startDate, start);
  const doShift = startMoved && hasDated && shiftBookings;
  const invalid = validateTripInput({
    name: trip.name,
    startDate: start,
    endDate: end,
    budget: trip.budget,
  });
  const bookings = doShift ? trip.bookings.map((b) => moveBookingDates(b, offset)) : trip.bookings;
  // Only what the new dates move out of the range is a warning, not what was already outside.
  // Counts only what the new dates push out of range: what was already outside the source
  // trip stays as it was and is not a new warning.
  const range = { startDate: start, endDate: end };
  const outside = moved
    ? trip.bookings.filter(
        (orig, i) => !bookingOutsideTrip(trip, orig) && bookingOutsideTrip(range, bookings[i]!),
      ).length
    : 0;
  // A spread entry (a hotel, per night) also covers its later days (review PR #75).
  const spanOutside = (r: { startDate: string; endDate: string }, e: Expense, shift: number) => {
    const first = addDays(e.date, shift);
    const last = addDays(first, (e.spreadDays ?? 1) - 1);
    return first < r.startDate || last > r.endDate;
  };
  const copiedMoney = keep ? linked : [];
  const outsideMoney = moved
    ? copiedMoney.filter(
        (e) => !spanOutside(trip, e, 0) && spanOutside(range, e, doShift ? offset : 0),
      ).length
    : 0;
  const lost = moved ? daysLostByShift(trip, start, end) : [];
  // Without the shift, an activity named like a booking lands on the new date while the
  // booking stays on the old one: the same ride then shows twice.
  // Only a booking that shows on the same day as the activity counts (bookingDates).
  const sameName =
    startMoved && !doShift
      ? trip.days.slice(0, daysBetween(start, end) + 1).flatMap((d) => {
          const onDay = trip.bookings.filter((b) => bookingDates(b).includes(d.date));
          const names = new Set(onDay.map((b) => norm(b.title)));
          return d.activities.map((a) => a.title).filter((t) => names.has(norm(t)));
        })
      : [];
  const needsWarning =
    (startMoved && hasDated) || lost.length > 0 || outside > 0 || outsideMoney > 0;

  const submit = () => {
    if (invalid || times.blockSave()) return;
    if (needsWarning && !warned) {
      setWarned(true);
      return;
    }
    onConfirm(keep, start, end, doShift);
  };

  return (
    <Dialog open onClose={onClose} title={`Nhân bản “${trip.name}”`} size="sm:max-w-sm">
      {warned ? (
        <div
          role="alert"
          className="flex gap-2 rounded-btn border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1.5 text-xs text-amber-800">
            {doShift ? (
              <p>
                <span className="font-medium text-amber-900">
                  {keep ? 'Đặt chỗ và khoản chi' : 'Đặt chỗ'} đã dời {offset > 0 ? 'tới' : 'lùi'}{' '}
                  {Math.abs(offset)} ngày.
                </span>{' '}
                Vé máy bay, tàu và phòng khách sạn nay có ngày thật mới, nên cần kiểm tra lại trước
                khi đi.
              </p>
            ) : (
              startMoved &&
              hasDated && (
                <p>
                  <span className="font-medium text-amber-900">
                    {keep ? 'Đặt chỗ và khoản chi' : 'Đặt chỗ'} giữ ngày cũ.
                  </span>{' '}
                  Chỉ lịch trình được dời sang {formatDateRange(start, end)}. Vé máy bay, tàu, phòng
                  khách sạn{keep ? ' và các khoản chi' : ''} vẫn ở ngày cũ, nên cần kiểm tra lại
                  trước khi đi.
                </p>
              )
            )}
            {sameName.length > 0 && (
              <p>
                <span className="font-medium text-amber-900">Hoạt động trùng tên đặt chỗ</span> sẽ
                hiện ở ngày mới, còn đặt chỗ ở ngày cũ: {[...new Set(sameName)].join(', ')}.
              </p>
            )}
            {outside > 0 && (
              <p>
                <span className="font-medium text-amber-900">{outside} đặt chỗ</span> nằm ngoài
                khoảng mới, sẽ hiện là “Ngoài kế hoạch”.
              </p>
            )}
            {outsideMoney > 0 && (
              <p>
                <span className="font-medium text-amber-900">{outsideMoney} khoản ghi chi</span> nằm
                ngoài khoảng mới, sẽ hiện là “Ngoài kế hoạch”.
              </p>
            )}
            {lost.length > 0 && (
              <p>
                <span className="font-medium text-amber-900">
                  {lost.length} ngày cuối có hoạt động
                </span>{' '}
                nằm ngoài khoảng mới sẽ không được chép.
              </p>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dup-start" className={labelCls}>
                Ngày bắt đầu
              </label>
              <DateInput
                id="dup-start"
                aria-label="Ngày bắt đầu"
                value={start}
                onChange={(v) => {
                  setUserDates(true);
                  setStart(v);
                  // Keeps the length set now — an end the user already moved stays moved.
                  setEnd(addDays(v, daysBetween(start, end)));
                  if (v === trip.startDate) setShiftBookings(false);
                  setWarned(false);
                }}
                onValidityChange={times.track('dup-start')}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="dup-end" className={labelCls}>
                Ngày kết thúc
              </label>
              <DateInput
                id="dup-end"
                aria-label="Ngày kết thúc"
                value={end}
                min={start}
                onChange={(v) => {
                  setUserDates(true);
                  setEnd(v);
                  setWarned(false);
                }}
                onValidityChange={times.track('dup-end')}
                className={INPUT_CLS}
              />
            </div>
          </div>
          {invalid && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600">
              {invalid}
            </p>
          )}
          {startMoved && hasDated && (
            <label className="mt-3 flex cursor-pointer gap-2.5 rounded-btn border border-slate-200 p-3">
              <input
                type="checkbox"
                className="mt-1 accent-brand-700"
                checked={shiftBookings}
                onChange={(e) => {
                  setShiftBookings(e.target.checked);
                  setWarned(false);
                }}
              />
              <span>
                <span className="block text-sm font-medium text-slate-800">
                  Dời cả {keep ? 'đặt chỗ và khoản chi' : 'đặt chỗ'} {offset > 0 ? 'tới' : 'lùi'}{' '}
                  {Math.abs(offset)} ngày
                </span>
                <span className="block text-xs text-slate-500">
                  Giữ đúng lịch trình với đặt chỗ. Vé và đặt phòng sẽ có ngày thật mới. Bỏ chọn thì
                  chỉ lịch trình được dời.
                </span>
              </span>
            </label>
          )}
          {linked.length > 0 ? (
            <fieldset className="mt-4 space-y-2">
              <legend className="sr-only">Chế độ nhân bản</legend>
              {MODES.map((m) => (
                <label
                  key={m.title}
                  className={`flex cursor-pointer gap-2.5 rounded-btn border p-3 ${keep === m.keep ? 'border-brand-700 bg-brand-50' : 'border-slate-200'}`}
                >
                  <input
                    type="radio"
                    name="dup-mode"
                    className="mt-1 accent-brand-700"
                    checked={keep === m.keep}
                    onChange={() => setKeep(m.keep)}
                    data-autofocus={!m.keep || undefined}
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-800">{m.title}</span>
                    <span className="block text-xs text-slate-500">{m.text}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <dl className="mt-3 space-y-1 rounded-btn bg-slate-50 p-3 text-xs text-slate-600">
            <div className="flex justify-between gap-2">
              <dt>Đặt chỗ sẽ chép</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">{trip.bookings.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Khoản ghi chi của đặt chỗ</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {linked.length} · {formatVnd(linkedSum)}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Khoản chi khác (không chép)</dt>
              <dd className="font-semibold text-slate-800 tabular-nums">
                {trip.expenses.length - linked.length}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Mã đặt chỗ</dt>
              <dd className="text-slate-800">không chép</dd>
            </div>
          </dl>
        </>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          onClick={warned ? () => setWarned(false) : onClose}
          className={btnSecondary}
        >
          {warned ? 'Quay lại' : 'Hủy'}
        </button>
        <button type="button" onClick={submit} disabled={!!invalid} className={btnPrimary}>
          Nhân bản
        </button>
      </div>
    </Dialog>
  );
}
