import {
  Bus,
  Copy,
  Hotel,
  MapPin,
  Pencil,
  Plane,
  Plus,
  Ticket,
  TrainFront,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/Dialog';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { googleMapsUrl } from '../../lib/maps';
import { formatVnd } from '../../lib/money';
import { addBooking, deleteBooking, roomFor, updateBooking } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Booking, BookingType, Trip } from '../../types/trip';
import { BookingForm } from './BookingForm';
import { BOOKING_TYPE_LABEL } from './bookingTypes';

const TYPE_ICON: Record<BookingType, typeof Plane> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  hotel: Hotel,
  other: Ticket,
};

/** "Thứ 3 10/03 · 08:30" from a datetime-local string (date-only values show no time). */
function when(value: string): string {
  const date = value.slice(0, 10);
  const time = value.length > 10 ? ` · ${value.slice(11, 16)}` : '';
  return `${weekdayVi(date)} ${formatDayMonth(date)}${time}`;
}

/** Copy-to-clipboard with a fallback for non-secure contexts (http on LAN testing). */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Bookings tab (GĐ4): sorted by start, booking code one tap to copy, CRUD as trip edits. */
export function BookingsView({ trip }: { trip: Trip }) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [form, setForm] = useState<{ edit?: Booking } | null>(null);
  const [deleting, setDeleting] = useState<Booking | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copy = async (b: Booking) => {
    if (!b.code) return;
    if (await copyText(b.code)) {
      setCopiedId(b.id);
      setTimeout(() => setCopiedId((id) => (id === b.id ? null : id)), 1500);
    }
  };

  const totalCost = trip.bookings.reduce((s, b) => s + (b.cost ?? 0), 0);
  const full = roomFor.bookings(trip) === 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {trip.bookings.length} đặt chỗ
          {totalCost > 0 && ` · ${formatVnd(totalCost)}`}
        </p>
        <button
          onClick={() => setForm({})}
          disabled={full}
          title={full ? 'Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới' : undefined}
          className="flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700 disabled:opacity-40"
        >
          <Plus size={16} />
          Thêm đặt chỗ
        </button>
      </div>

      {trip.bookings.length === 0 && (
        <p className="rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
          Chưa có đặt chỗ nào — lưu vé xe/tàu/máy bay/khách sạn ở đây để xem đúng ngày trên lịch
          trình và màn Hôm nay.
        </p>
      )}

      {trip.bookings.map((b) => {
        const Icon = TYPE_ICON[b.type];
        return (
          <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="mt-0.5 rounded-lg bg-indigo-100 p-1.5 text-indigo-600">
                  <Icon size={16} />
                </span>
                <div className="min-w-0">
                  <p className="leading-tight font-medium break-words">{b.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {BOOKING_TYPE_LABEL[b.type]} · {when(b.start)}
                    {b.end && ` → ${when(b.end)}`}
                  </p>
                  {b.cost != null && b.cost > 0 && (
                    <p className="text-xs text-slate-500">{formatVnd(b.cost)}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {b.code && (
                      <button
                        onClick={() => void copy(b)}
                        className="flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 font-mono text-xs font-semibold text-slate-700 active:bg-slate-200"
                        aria-label={`Sao chép mã ${b.code}`}
                      >
                        <Copy size={13} />
                        {copiedId === b.id ? 'Đã sao chép!' : b.code}
                      </button>
                    )}
                    {b.place && (
                      <a
                        href={googleMapsUrl(b.place)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex min-h-9 items-center gap-1 rounded-lg bg-brand-50 px-2.5 text-xs font-medium text-brand-700"
                      >
                        <MapPin size={13} />
                        <span className="max-w-48 truncate">{b.place.name}</span>
                      </a>
                    )}
                  </div>
                  {b.note && <p className="mt-1 text-xs break-words text-slate-400">{b.note}</p>}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  onClick={() => setForm({ edit: b })}
                  aria-label={`Sửa ${b.title}`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => setDeleting(b)}
                  aria-label={`Xóa ${b.title}`}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-500"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {form && (
        <BookingForm
          trip={trip}
          initial={form.edit}
          onClose={() => setForm(null)}
          onSave={(input) => {
            const editId = form.edit?.id;
            updateTrip(trip.id, (t) =>
              editId ? updateBooking(t, editId, input) : addBooking(t, input),
            );
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          open
          title="Xóa đặt chỗ?"
          message={deleting.title}
          confirmLabel="Xóa"
          onClose={() => setDeleting(null)}
          onConfirm={() => updateTrip(trip.id, (t) => deleteBooking(t, deleting.id))}
        />
      )}
    </div>
  );
}
