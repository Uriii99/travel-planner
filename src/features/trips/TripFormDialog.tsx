import { TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  Dialog,
  inputCls,
  labelCls,
} from '../../components/Dialog';
import { addDays, formatDayMonth, todayInVietnam, weekdayVi } from '../../lib/dates';
import { MAX_NAME_LENGTH, validateTripInput, type TripFormValues } from '../../lib/tripValidation';
import { daysLostByRange } from '../../store/tripOps';
import type { Trip } from '../../types/trip';

type Props = {
  /** Trip being edited; omit to create a new one. */
  trip?: Trip;
  onClose: () => void;
  onSubmit: (values: TripFormValues) => void;
};

/** Mount only while open so the form starts from fresh values each time. */
export function TripFormDialog({ trip, onClose, onSubmit }: Props) {
  const [values, setValues] = useState<TripFormValues>(() => {
    if (trip) return { name: trip.name, startDate: trip.startDate, endDate: trip.endDate };
    const start = addDays(todayInVietnam(), 7);
    return { name: '', startDate: start, endDate: addDays(start, 2) };
  });
  const [touched, setTouched] = useState(false);
  const [confirmLoss, setConfirmLoss] = useState(false);

  const error = validateTripInput(values);
  const lost = trip && !error ? daysLostByRange(trip, values.startDate, values.endDate) : [];
  const dayNumber = (dayId: string) => (trip?.days.findIndex((d) => d.id === dayId) ?? 0) + 1;

  const set = (patch: Partial<TripFormValues>) => {
    setValues((v) => {
      const next = { ...v, ...patch };
      // Keep the range valid while picking: moving the start past the end drags the end along.
      if (patch.startDate && next.endDate < patch.startDate) next.endDate = patch.startDate;
      return next;
    });
    setConfirmLoss(false);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (error) return;
    if (lost.length > 0 && !confirmLoss) {
      setConfirmLoss(true);
      return;
    }
    onSubmit({ ...values, name: values.name.trim() });
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={trip ? 'Sửa chuyến đi' : 'Chuyến đi mới'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="trip-name" className={labelCls}>
            Tên chuyến đi
          </label>
          <input
            id="trip-name"
            autoFocus
            value={values.name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="vd Đà Lạt 3N2Đ"
            className={inputCls}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="trip-start" className={labelCls}>
              Ngày bắt đầu
            </label>
            <input
              id="trip-start"
              type="date"
              value={values.startDate}
              onChange={(e) => set({ startDate: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="trip-end" className={labelCls}>
              Ngày kết thúc
            </label>
            <input
              id="trip-end"
              type="date"
              value={values.endDate}
              min={values.startDate}
              onChange={(e) => set({ endDate: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>

        {touched && error && <p className="text-sm text-red-600">{error}</p>}

        {confirmLoss && lost.length > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="flex items-center gap-1.5 font-medium">
              <TriangleAlert size={16} /> Các ngày sau sẽ bị xóa cùng hoạt động:
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-6">
              {lost.map((d) => (
                <li key={d.id}>
                  Ngày {dayNumber(d.id)} · {weekdayVi(d.date)} {formatDayMonth(d.date)}
                  {d.title ? ` – ${d.title}` : ''}: {d.activities.length} hoạt động
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={btnSecondary}>
            Hủy
          </button>
          <button type="submit" className={confirmLoss ? btnDanger : btnPrimary}>
            {confirmLoss ? `Xóa ${lost.length} ngày và lưu` : trip ? 'Lưu' : 'Tạo chuyến đi'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
