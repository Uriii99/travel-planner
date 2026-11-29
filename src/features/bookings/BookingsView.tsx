import { Copy, Hotel, Pencil, Plane, Plus, Trash2, TrainFront, Bus, Ticket } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/Dialog';
import { formatDayMonth, weekdayVi } from '../../lib/dates';
import { formatVnd } from '../../lib/money';
import { addBooking, deleteBooking, updateBooking } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Booking, BookingType, Trip } from '../../types/trip';
import { BookingForm } from './BookingForm';

const TYPE_ICON: Record<BookingType, typeof Plane> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  hotel: Hotel,
  other: Ticket,
};

const TYPE_LABEL: Record<BookingType, string> = {
  flight: 'Máy bay',
  train: 'Tàu',
  bus: 'Xe khách',
  hotel: 'Khách sạn',
  other: 'Khác',
};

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
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

export function BookingsView({ trip }: { trip: Trip }) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [form, setForm] = useState<{ edit?: Booking } | null>(null);
  const [deleting, setDeleting] = useState<Booking | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copy = async (b: Booking) => {
    if (!b.code) return;
    if (await copyText(b.code)) {
      setCopiedId(b.id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{trip.bookings.length} đặt chỗ</p>
        <button
          onClick={() => setForm({})}
          className="flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white active:bg-blue-700"
        >
          <Plus size={16} />
          Thêm đặt chỗ
        </button>
      </div>

      {trip.bookings.length === 0 && (
        <p className="rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
          Chưa có đặt chỗ nào — lưu vé xe/tàu/máy bay/khách sạn ở đây để xem đúng ngày trên lịch
          trình.
        </p>
      )}

      {trip.bookings.map((b) => {
        const Icon = TYPE_ICON[b.type];
        return (
          <div key={b.id} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 rounded-lg bg-indigo-100 p-1.5 text-indigo-600">
                  <Icon size={16} />
                </span>
                <div>
                  <p className="font-medium leading-tight">{b.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {TYPE_LABEL[b.type]} · {weekdayVi(b.start.slice(0, 10))}{' '}
                    {formatDayMonth(b.start.slice(0, 10))}
                    {b.start.length > 10 && ` · ${b.start.slice(11, 16)}`}
                    {b.cost ? ` · ${formatVnd(b.cost)}` : ''}
                  </p>
                  {b.code && (
                    <button
                      onClick={() => void copy(b)}
                      className="mt-1.5 flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 font-mono text-xs font-semibold text-slate-700 active:bg-slate-200"
                      aria-label={`Sao chép mã ${b.code}`}
                    >
                      <Copy size={13} />
                      {copiedId === b.id ? 'Đã sao chép!' : b.code}
                    </button>
                  )}
                  {b.note && <p className="mt-1 text-xs text-slate-400">{b.note}</p>}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  onClick={() => setForm({ edit: b })}
                  aria-label="Sửa"
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
                >
                  <Pencil size={15} />
                </button>
                <button
                  onClick={() => setDeleting(b)}
                  aria-label="Xóa"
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
          initial={form.edit}
          onClose={() => setForm(null)}
          onSave={(input) =>
            updateTrip(trip.id, (t) =>
              form.edit ? updateBooking(t, form.edit!.id, input) : addBooking(t, input),
            )
          }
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
