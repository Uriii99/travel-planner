import { TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Dialog, labelCls } from '../../components/Dialog';
import { btnDanger, btnPrimary, btnSecondary, INPUT_CLS } from '../../components/ui';
import { DateInput } from '../../components/DateInput';
import { MoneyInput } from '../../components/MoneyInput';
import { addDays, formatDayMonth, todayInVietnam, weekdayVi } from '../../lib/dates';
import { parseVnd } from '../../lib/money';
import { useTimeFields } from '../../lib/useTimeFields';
import { MAX_NAME_LENGTH, validateTripInput, type TripFormValues } from '../../lib/tripValidation';
import { daysLostByRange, daysLostByShift } from '../../store/tripOps';
import type { Trip } from '../../types/trip';

/** How existing days follow a date change: move the plan, or keep activities on their dates. */
export type DateChangeMode = 'shift' | 'keep';

type Props = {
  /** Trip being edited; omit to create a new one. */
  trip?: Trip;
  onClose: () => void;
  onSubmit: (values: TripFormValues, mode: DateChangeMode) => void;
};

/** Mount only while open so the form starts from fresh values each time. */
export function TripFormDialog({ trip, onClose, onSubmit }: Props) {
  const [values, setValues] = useState<TripFormValues>(() => {
    if (trip)
      return {
        name: trip.name,
        startDate: trip.startDate,
        endDate: trip.endDate,
      };
    const start = addDays(todayInVietnam(), 7);
    return { name: '', startDate: start, endDate: addDays(start, 2) };
  });
  const [touched, setTouched] = useState(false);
  const [confirmLoss, setConfirmLoss] = useState(false);
  const [mode, setMode] = useState<DateChangeMode>('shift');

  // Budget is typed as free text (parseVnd: "5tr", "12.000.000"). An unparseable value
  // blocks saving instead of silently clearing the budget.
  const [budgetRaw, setBudgetRaw] = useState(trip?.budget != null ? String(trip.budget) : '');
  const parsedBudget = budgetRaw.trim() ? parseVnd(budgetRaw) : null;
  const budgetInvalid =
    budgetRaw.trim() !== '' && (parsedBudget === null || parsedBudget <= 0 || parsedBudget > 1e12);
  const budget = budgetInvalid ? undefined : (parsedBudget ?? undefined);

  const error = validateTripInput(values) ?? (budgetInvalid ? 'Ngân sách chưa hợp lệ.' : null);
  // Moving the start date: offer to move the whole plan (the usual intent) instead of
  // keeping activities pinned to calendar dates that are no longer in the trip.
  const hasActivities = !!trip?.days.some((d) => d.activities.length > 0);
  const startMoved = !!trip && !error && values.startDate !== trip.startDate && hasActivities;
  const effectiveMode: DateChangeMode = startMoved ? mode : 'keep';
  const lost =
    trip && !error
      ? effectiveMode === 'shift'
        ? daysLostByShift(trip, values.startDate, values.endDate)
        : daysLostByRange(trip, values.startDate, values.endDate)
      : [];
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

  const times = useTimeFields();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (times.blockSave() || error) return;
    if (lost.length > 0 && !confirmLoss) {
      setConfirmLoss(true);
      return;
    }
    onSubmit({ ...values, name: values.name.trim(), budget }, effectiveMode);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={trip ? 'Sửa kế hoạch' : 'Kế hoạch mới'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="trip-name" className={labelCls}>
            Tên kế hoạch
          </label>
          <input
            id="trip-name"
            autoFocus
            data-autofocus
            value={values.name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="vd Đà Lạt 3N2Đ"
            className={INPUT_CLS}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="trip-start" className={labelCls}>
              Ngày bắt đầu
            </label>
            <DateInput
              id="trip-start"
              value={values.startDate}
              onValidityChange={times.track('trip-start')}
              onChange={(v) => set({ startDate: v })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="trip-end" className={labelCls}>
              Ngày kết thúc
            </label>
            <DateInput
              id="trip-end"
              value={values.endDate}
              min={values.startDate}
              onValidityChange={times.track('trip-end')}
              onChange={(v) => set({ endDate: v })}
              className={INPUT_CLS}
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="trip-budget" className={labelCls}>
              Ngân sách{' '}
              <span className="font-normal text-slate-500">(tuỳ chọn, vd 5tr, 12.000.000)</span>
            </label>
            <MoneyInput
              id="trip-budget"
              positive
              className={INPUT_CLS}
              value={budgetRaw}
              placeholder="vd 5tr, 12.000.000"
              errorText="Chưa hiểu số tiền — thử kiểu 5tr, 12.000.000"
              onChange={(raw) => {
                setBudgetRaw(raw);
                setConfirmLoss(false);
              }}
            />
          </div>
        </div>

        {touched && error && <p className="text-sm text-red-600">{error}</p>}

        {startMoved && (
          <fieldset className="space-y-1.5 rounded-chip border border-slate-200 p-3 text-sm">
            <legend className="px-1 text-xs font-medium text-slate-500">Lịch trình đã có</legend>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="date-mode"
                checked={mode === 'shift'}
                onChange={() => {
                  setMode('shift');
                  setConfirmLoss(false);
                }}
                className="mt-0.5"
              />
              <span>
                <b>Dời cả lịch trình</b> theo ngày bắt đầu mới (Ngày 1 vẫn là Ngày 1)
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="radio"
                name="date-mode"
                checked={mode === 'keep'}
                onChange={() => {
                  setMode('keep');
                  setConfirmLoss(false);
                }}
                className="mt-0.5"
              />
              <span>Giữ hoạt động ở đúng ngày lịch cũ (ngày nằm ngoài khoảng mới sẽ bị xóa)</span>
            </label>
          </fieldset>
        )}

        {confirmLoss && lost.length > 0 && (
          <div className="rounded-chip border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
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
            {confirmLoss ? `Xóa ${lost.length} ngày và lưu` : trip ? 'Lưu' : 'Tạo kế hoạch'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
