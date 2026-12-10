import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { DateInput } from '../../components/DateInput';
import { Dialog, labelCls } from '../../components/Dialog';
import { btnPrimary, btnSecondary, INPUT_CLS } from '../../components/ui';
import { addDays, daysBetween, formatDateRange } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import { useTimeFields } from '../../lib/useTimeFields';
import { bookingLinkedExpenses, daysLostByShift } from '../../store/tripOps';
import type { Trip } from '../../types/trip';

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

/**
 * Nhân bản: pick the copy's dates (the plan days move, bookings and expenses keep their
 * real dates) and, when the trip has linked money, whether to keep it. Shortening the
 * range drops the days past the new end, so that is warned about too.
 */
export function DuplicateTripDialog({
  trip,
  onClose,
  onConfirm,
}: {
  trip: Trip;
  onClose: () => void;
  onConfirm: (keepBookingExpenses: boolean, startDate: string, endDate: string) => void;
}) {
  const span = daysBetween(trip.startDate, trip.endDate);
  const [keep, setKeep] = useState(false);
  const [start, setStart] = useState(trip.startDate);
  const [end, setEnd] = useState(trip.endDate);
  const [warned, setWarned] = useState(false);
  const times = useTimeFields();
  const linked = bookingLinkedExpenses(trip);
  const linkedSum = linked.reduce((s, e) => s + e.amount, 0);
  const moved = start !== trip.startDate || end !== trip.endDate;
  const hasDated = trip.bookings.length > 0 || trip.expenses.length > 0;
  const lost = moved ? daysLostByShift(trip, start, end) : [];
  const needsWarning = moved && (hasDated || lost.length > 0);

  const submit = () => {
    if (times.blockSave()) return;
    if (needsWarning && !warned) {
      setWarned(true);
      return;
    }
    onConfirm(keep, start, end);
  };

  return (
    <Dialog open onClose={onClose} title={`Nhân bản “${trip.name}”`} size="sm:max-w-sm">
      {warned ? (
        <div
          role="alert"
          className="flex gap-2 rounded-btn border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1.5">
            {hasDated && (
              <p className="text-xs text-amber-800">
                <span className="font-medium text-amber-900">
                  Đặt chỗ và khoản chi giữ ngày cũ.
                </span>{' '}
                Chỉ lịch trình được dời sang {formatDateRange(start, end)}. Vé máy bay, tàu, phòng
                khách sạn và các khoản chi vẫn ở ngày cũ, nên cần kiểm tra lại trước khi đi.
              </p>
            )}
            {lost.length > 0 && (
              <p className="text-xs text-amber-800">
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
                  setStart(v);
                  setEnd(addDays(v, span));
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
                  setEnd(v);
                  setWarned(false);
                }}
                onValidityChange={times.track('dup-end')}
                className={INPUT_CLS}
              />
            </div>
          </div>
          {linked.length > 0 || trip.bookings.length > 0 ? (
            <fieldset className="mt-4 space-y-2">
              <legend className="sr-only">Chế độ nhân bản</legend>
              {linked.length > 0 &&
                MODES.map((m) => (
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
        <button type="button" onClick={submit} className={btnPrimary}>
          Nhân bản
        </button>
      </div>
    </Dialog>
  );
}
