import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { btnPrimary, btnSecondary } from '../../components/ui';
import { formatVnd } from '../../lib/money';
import { bookingLinkedExpenses } from '../../store/tripOps';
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

/** Asked only when the trip has money logged from its bookings; "Chỉ lấy làm mẫu" by default. */
export function DuplicateTripDialog({
  trip,
  onClose,
  onConfirm,
}: {
  trip: Trip;
  onClose: () => void;
  onConfirm: (keepBookingExpenses: boolean) => void;
}) {
  const [keep, setKeep] = useState(false);
  const linked = bookingLinkedExpenses(trip);
  const linkedSum = linked.reduce((s, e) => s + e.amount, 0);
  return (
    <Dialog open onClose={onClose} title={`Nhân bản “${trip.name}”`} size="sm:max-w-sm">
      <fieldset className="space-y-2">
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
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className={btnSecondary}>
          Hủy
        </button>
        <button type="button" onClick={() => onConfirm(keep)} className={btnPrimary}>
          Nhân bản
        </button>
      </div>
    </Dialog>
  );
}
