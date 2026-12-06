import { Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ConfirmDialog, Dialog, labelCls } from '../../components/Dialog';
import { normName, useDuplicateConfirm } from '../../components/useDuplicateConfirm';
import { btnPrimary, btnSecondary, INPUT_CLS } from '../../components/ui';
import { TimeInput } from '../../components/TimeInput';
import { useTimeFields } from '../../lib/useTimeFields';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { formatVnd, parseVnd } from '../../lib/money';
import type { ActivityInput } from '../../store/tripOps';
import type { Activity, Day } from '../../types/trip';
import {
  fromFormValues,
  NOTE_MAX,
  TITLE_MAX,
  toFormValues,
  type ActivityFormErrors,
  type ActivityFormValues,
} from './activityForm';
import { CATEGORIES, CATEGORY_KEYS } from './categories';
import { PlaceField } from './PlaceField';

type Props = {
  days: Day[];
  dayId: string;
  /** Activity being edited; omit to add a new one to `dayId`. */
  activity?: Activity;
  onClose: () => void;
  onSave: (input: ActivityInput, dayId: string) => void;
  onDelete: () => void;
  /** Where the pick-map starts when the activity has no place yet. */
  near: { lat: number; lng: number } | null;
};

/** Mount only while open so the form starts from fresh values each time. */
export function ActivityDialog({ days, dayId, activity, onClose, onSave, onDelete, near }: Props) {
  const [values, setValues] = useState<ActivityFormValues>(() => toFormValues(activity, dayId));
  const { guard, dialog: dupDialog } = useDuplicateConfirm({
    noun: 'hoạt động',
    where: 'trong ngày này',
  });
  const [errors, setErrors] = useState<ActivityFormErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const set = (patch: Partial<ActivityFormValues>) => setValues((v) => ({ ...v, ...patch }));

  const times = useTimeFields();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (times.blockSave()) return; // an unfinished time ("18:3") must not save the old one
    const result = fromFormValues(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    // Same-title repeats are legitimate ACROSS days ("Ăn sáng" every morning) but almost
    // always a slip within one day — guard only that case, and only for new adds: an
    // edit is supposed to keep its title.
    const title = result.input.title;
    guard(
      !activity &&
        (days.find((d) => d.id === values.dayId)?.activities ?? []).some(
          (a) => normName(a.title) === normName(title),
        ),
      title,
      () => {
        onSave(result.input, values.dayId);
        onClose();
      },
      () => {
        set({ title: '' });
        // Caret back to the emptied title once the confirm is gone (review UI-6 round 6).
        setTimeout(() => document.getElementById('act-title')?.focus(), 0);
      },
    );
  };

  const costPreview = values.cost.trim() ? parseVnd(values.cost) : undefined;

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={activity ? 'Sửa hoạt động' : 'Thêm hoạt động'}
        size="sm:max-w-md"
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Tên hoạt động" htmlFor="act-title" error={errors.title}>
            <input
              id="act-title"
              autoFocus={!activity}
              data-autofocus={!activity || undefined}
              value={values.title}
              maxLength={TITLE_MAX}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="vd Đi bộ quanh Hồ Xuân Hương"
              className={INPUT_CLS}
            />
          </Field>

          <PlaceField
            value={values.place}
            onChange={(place) => set({ place })}
            fallbackName={values.title.trim() || 'Địa điểm đã chọn'}
            near={near}
          />

          <div className="grid grid-cols-2 gap-3">
            <Field label="Giờ bắt đầu" htmlFor="act-start">
              <TimeInput
                id="act-start"
                pickerTitle="Giờ bắt đầu"
                value={values.startTime}
                onChange={(startTime) => set({ startTime })}
                onValidityChange={times.track('act-start')}
                className={INPUT_CLS}
              />
            </Field>
            <Field label="Giờ kết thúc" htmlFor="act-end">
              <TimeInput
                id="act-end"
                pickerTitle="Giờ kết thúc"
                value={values.endTime}
                onChange={(endTime) => set({ endTime })}
                onValidityChange={times.track('act-end')}
                className={INPUT_CLS}
              />
            </Field>
            {errors.time && <p className="col-span-2 -mt-2 text-sm text-red-600">{errors.time}</p>}
          </div>

          <div>
            <div className={labelCls}>Loại</div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Loại hoạt động">
              {CATEGORY_KEYS.map((key) => {
                const c = CATEGORIES[key];
                const Icon = c.icon;
                const active = values.category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set({ category: key })}
                    className={`inline-flex items-center gap-1.5 rounded-btn border px-3 py-2 text-sm ${
                      active
                        ? 'border-brand-600 bg-brand-50 font-medium text-brand-700'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon size={14} />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Chi phí dự kiến" htmlFor="act-cost" error={errors.cost}>
              <input
                id="act-cost"
                inputMode="decimal"
                autoComplete="off"
                value={values.cost}
                onChange={(e) => set({ cost: e.target.value })}
                placeholder="vd 50k, 1tr2"
                className={INPUT_CLS}
              />
              {!errors.cost && (
                <p
                  className={`mt-1 text-xs ${costPreview === null ? 'text-red-600' : 'text-slate-500'}`}
                >
                  {costPreview == null
                    ? costPreview === null
                      ? 'Chưa hiểu số tiền này'
                      : 'Gõ 50k, 1tr2, 1.5tr hoặc 150000'
                    : `= ${formatVnd(costPreview)}`}
                </p>
              )}
            </Field>
            <Field label="Ngày" htmlFor="act-day">
              <select
                id="act-day"
                value={values.dayId}
                onChange={(e) => set({ dayId: e.target.value })}
                className={INPUT_CLS}
              >
                {days.map((d, i) => (
                  <option key={d.id} value={d.id}>
                    Ngày {i + 1} · {weekdayVi(d.date)} {formatDayMonth(d.date)}
                    {d.title ? ` – ${d.title}` : ''}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Ghi chú" htmlFor="act-note">
            <textarea
              id="act-note"
              rows={2}
              maxLength={NOTE_MAX}
              value={values.note}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="Tùy chọn"
              className={INPUT_CLS}
            />
          </Field>

          <Field label="Link (đặt chỗ, bài review…)" htmlFor="act-link" error={errors.link}>
            <input
              id="act-link"
              type="url"
              inputMode="url"
              value={values.link}
              onChange={(e) => set({ link: e.target.value })}
              placeholder="https://…"
              className={INPUT_CLS}
            />
          </Field>

          <div className="flex items-center gap-2 pt-1">
            {activity && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-btn px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 size={16} />
                Xóa
              </button>
            )}
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={onClose} className={btnSecondary}>
                Hủy
              </button>
              <button type="submit" className={btnPrimary}>
                {activity ? 'Lưu' : 'Thêm'}
              </button>
            </div>
          </div>
        </form>

        <ConfirmDialog
          open={confirmDelete}
          title="Xóa hoạt động?"
          message={
            <>
              Xóa <b className="text-slate-800">{activity?.title}</b> khỏi lịch trình?
            </>
          }
          confirmLabel="Xóa"
          onConfirm={() => {
            onDelete();
            onClose();
          }}
          onClose={() => setConfirmDelete(false)}
        />
      </Dialog>
      {dupDialog}
    </>
  );
}

type FieldProps = {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
};

function Field({ label, htmlFor, error, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={htmlFor} className={labelCls}>
        {label}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
