import { useState } from 'react';
import { Dialog, labelCls } from '../../components/Dialog';
import { normName, useDuplicateConfirm } from '../../components/useDuplicateConfirm';
import { btnPrimary, INPUT_CLS, pickerCls } from '../../components/ui';
import { DateInput } from '../../components/DateInput';
import { MoneyInput } from '../../components/MoneyInput';
import { OutsideRangeNote } from '../../components/OutsideRangeNote';
import { TimeInput } from '../../components/TimeInput';
import { useTimeFields } from '../../lib/useTimeFields';
import { joinDateTime } from '../../lib/time';
import type { Booking, Trip } from '../../types/trip';
import { PlaceField } from '../itinerary/PlaceField';
import {
  BOOKING_TYPES,
  BOOKING_TYPE_LABEL,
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
          <div
            className="grid grid-cols-3 gap-1.5 sm:grid-cols-5"
            role="group"
            aria-label="Loại đặt chỗ"
          >
            {BOOKING_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => set({ type: t })}
                aria-pressed={v.type === t}
                className={`min-h-11 text-sm ${pickerCls(v.type === t)}`}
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
            <span className={labelCls} id="bk-start-label">
              {v.type === 'hotel' ? 'Nhận phòng' : 'Khởi hành'}
            </span>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <DateInput
                  id="bk-start"
                  aria-label={`${v.type === 'hotel' ? 'Nhận phòng' : 'Khởi hành'} — ngày`}
                  value={v.start.slice(0, 10)}
                  onChange={(d) => set({ start: joinDateTime(d, v.start.slice(11, 16)) })}
                  showWeekday
                  className={INPUT_CLS}
                />
              </div>
              <div className="w-28 shrink-0">
                <TimeInput
                  id="bk-start-time"
                  onValidityChange={times.track('bk-start-time')}
                  aria-label={`${v.type === 'hotel' ? 'Nhận phòng' : 'Khởi hành'} — giờ`}
                  pickerTitle={v.type === 'hotel' ? 'Giờ nhận phòng' : 'Giờ khởi hành'}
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
            <span className={labelCls}>
              {v.type === 'hotel' ? 'Trả phòng' : 'Đến nơi'}{' '}
              <span className="font-normal text-slate-500">(tuỳ chọn)</span>
            </span>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <DateInput
                  id="bk-end"
                  aria-label={`${v.type === 'hotel' ? 'Trả phòng' : 'Đến nơi'} — ngày`}
                  value={v.end.slice(0, 10)}
                  min={v.start.slice(0, 10) || undefined}
                  allowEmpty
                  onChange={(d) => set({ end: joinDateTime(d, v.end.slice(11, 16)) })}
                  showWeekday
                  className={INPUT_CLS}
                />
              </div>
              <div className="w-28 shrink-0">
                <TimeInput
                  id="bk-end-time"
                  onValidityChange={times.track('bk-end-time')}
                  aria-label={`${v.type === 'hotel' ? 'Trả phòng' : 'Đến nơi'} — giờ`}
                  pickerTitle={v.type === 'hotel' ? 'Giờ trả phòng' : 'Giờ đến nơi'}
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
                review). A hotel's check-out day does count. */}
            <OutsideRangeNote trip={trip} date={v.type === 'hotel' ? v.end.slice(0, 10) : ''} />
          </div>

          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <label className={labelCls} htmlFor="bk-code">
                Mã đặt chỗ <span className="font-normal text-slate-500">(tuỳ chọn)</span>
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
                Giá <span className="font-normal text-slate-500">(tuỳ chọn)</span>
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

          <div>
            <span className={labelCls}>
              {v.type === 'hotel' ? 'Địa chỉ khách sạn' : 'Địa điểm'}{' '}
              <span className="font-normal text-slate-500">(tuỳ chọn)</span>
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
