import { useState } from 'react';
import { Dialog, btnPrimary, inputCls, labelCls } from '../../components/Dialog';
import { formatVnd, parseVnd } from '../../lib/money';
import type { Booking, Trip } from '../../types/trip';
import { PlaceField } from '../itinerary/PlaceField';
import {
  BOOKING_TYPES,
  BOOKING_TYPE_LABEL,
  MAX_VND,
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
    note: initial?.note ?? '',
    place: initial?.place ?? null,
  }));
  const [touched, setTouched] = useState(false);
  const set = (patch: Partial<BookingFormValues>) => setV((prev) => ({ ...prev, ...patch }));

  const error = validateBooking(v);
  const costPreview = v.cost.trim() ? parseVnd(v.cost) : null;
  const near =
    trip.days.flatMap((d) => d.activities).find((a) => a.place)?.place ??
    trip.bookings.find((b) => b.place)?.place ??
    null;

  const save = () => {
    setTouched(true);
    if (error) return;
    onSave(toBookingInput(v));
    onClose();
  };

  return (
    <Dialog open onClose={onClose} title={initial ? 'Sửa đặt chỗ' : 'Thêm đặt chỗ'}>
      <div className="space-y-3 px-5 pt-1 pb-5">
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Loại đặt chỗ">
          {BOOKING_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => set({ type: t })}
              aria-pressed={v.type === t}
              className={`min-h-10 rounded-xl border text-xs font-medium ${
                v.type === t
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'
              }`}
            >
              {BOOKING_TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        <div>
          <label className={labelCls} htmlFor="bk-title">
            Tên <span className="font-normal text-slate-400">(vd VN245 HN–Đà Nẵng)</span>
          </label>
          <input
            id="bk-title"
            autoFocus
            className={inputCls}
            value={v.title}
            maxLength={500}
            onChange={(e) => set({ title: e.target.value })}
          />
        </div>

        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <label className={labelCls} htmlFor="bk-start">
              {v.type === 'hotel' ? 'Nhận phòng' : 'Khởi hành'}
            </label>
            <input
              id="bk-start"
              type="datetime-local"
              className={inputCls}
              value={v.start}
              onChange={(e) => set({ start: e.target.value })}
            />
          </div>
          <div className="min-w-0 flex-1">
            <label className={labelCls} htmlFor="bk-end">
              {v.type === 'hotel' ? 'Trả phòng' : 'Đến nơi'}{' '}
              <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-end"
              type="datetime-local"
              className={inputCls}
              value={v.end}
              min={v.start || undefined}
              onChange={(e) => set({ end: e.target.value })}
            />
          </div>
        </div>

        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <label className={labelCls} htmlFor="bk-code">
              Mã đặt chỗ <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-code"
              className={`${inputCls} font-mono`}
              value={v.code}
              maxLength={100}
              placeholder="vd 7KLM2P"
              autoCapitalize="characters"
              onChange={(e) => set({ code: e.target.value })}
            />
          </div>
          <div className="min-w-0 flex-1">
            <label className={labelCls} htmlFor="bk-cost">
              Giá <span className="font-normal text-slate-400">(tuỳ chọn)</span>
            </label>
            <input
              id="bk-cost"
              inputMode="decimal"
              className={inputCls}
              value={v.cost}
              placeholder="vd 1tr5"
              onChange={(e) => set({ cost: e.target.value })}
            />
            {costPreview !== null && costPreview <= MAX_VND && (
              <p className="mt-0.5 text-xs text-emerald-700">= {formatVnd(costPreview)}</p>
            )}
          </div>
        </div>

        <div>
          <span className={labelCls}>
            {v.type === 'hotel' ? 'Địa chỉ khách sạn' : 'Địa điểm'}{' '}
            <span className="font-normal text-slate-400">(tuỳ chọn)</span>
          </span>
          <PlaceField
            value={v.place}
            onChange={(place) => set({ place })}
            fallbackName={v.title.trim() || 'Địa điểm đặt chỗ'}
            near={near}
          />
        </div>

        <div>
          <label className={labelCls} htmlFor="bk-note">
            Ghi chú <span className="font-normal text-slate-400">(tuỳ chọn)</span>
          </label>
          <input
            id="bk-note"
            className={inputCls}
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
  );
}
