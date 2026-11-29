import {
  CalendarDays,
  Copy,
  Download,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { btnPrimary, ConfirmDialog } from '../../components/Dialog';
import { formatDateRange, todayInVietnam } from '../../lib/dates';
import { formatVndShort } from '../../lib/money';
import { linkClick, navigate, tripPath } from '../../lib/router';
import { sortTrips, tripStatus, type TripStatus } from '../../lib/tripStatus';
import { duplicateTrip, shiftTripDates, updateTripInfo } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Trip } from '../../types/trip';
import { TripFormDialog } from './TripFormDialog';
import { AccountMenu } from '../../components/AccountMenu';
import { ExpenseFab } from '../expenses/ExpenseFab';

const STATUS: Record<TripStatus, { label: string; cls: string }> = {
  upcoming: { label: 'Sắp tới', cls: 'bg-sky-100 text-sky-700' },
  ongoing: { label: 'Đang đi', cls: 'bg-emerald-100 text-emerald-700' },
  past: { label: 'Đã đi', cls: 'bg-slate-200 text-slate-600' },
};

const GRADIENTS = [
  'from-emerald-400 to-sky-500',
  'from-sky-400 to-indigo-500',
  'from-amber-400 to-rose-500',
  'from-violet-400 to-fuchsia-500',
  'from-teal-400 to-lime-500',
];

/** Stable colour per trip so cards don't change colour when the list is re-sorted. */
const gradientFor = (id: string) =>
  GRADIENTS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % GRADIENTS.length]!;

type Editing = { mode: 'new' } | { mode: 'edit'; trip: Trip } | null;

/** Export one trip as a JSON backup file (GĐ4 utility). */
function exportTripJson(trip: Trip) {
  const blob = new Blob([JSON.stringify(trip, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${trip.name.replace(/[^\w\s-]/g, '').trim() || 'chuyen-di'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Validate shape enough to import safely — full validation still happens server-side on sync. */
function parseImportedTrip(text: string): Trip | null {
  try {
    const obj = JSON.parse(text) as Trip;
    if (
      typeof obj?.id === 'string' &&
      typeof obj?.name === 'string' &&
      typeof obj?.startDate === 'string' &&
      typeof obj?.endDate === 'string' &&
      Array.isArray(obj?.days) &&
      Array.isArray(obj?.expenses)
    ) {
      return obj;
    }
    return null;
  } catch {
    return null;
  }
}

export function TripsPage() {
  const { trips, addTrip, updateTrip, deleteTrip } = useTrips();
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const today = todayInVietnam();
  const sorted = sortTrips(trips, today);
  // Ongoing trip drives both the "Hôm nay" shortcut and the quick-expense FAB on this
  // screen — mid-trip is exactly when one-thumb expense logging matters (review 1.7).
  const ongoing = sorted.find((t) => tripStatus(t, today) === 'ongoing');

  // GĐ4 utilities: duplicate clones with fresh ids (new version-1 trip, syncs as creation);
  // import re-keys the backup the same way so it can never collide with the original.
  // addTrip() builds an EMPTY trip from dates — duplication/import needs the object
  // inserted as-is, so we append directly (same as addTrip does internally).
  const insertTrip = (trip: Trip) => useTrips.setState((s) => ({ trips: [...s.trips, trip] }));
  const duplicateOne = (trip: Trip) => insertTrip(duplicateTrip(trip));

  const importJson = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const parsed = parseImportedTrip(await file.text());
      if (!parsed) {
        window.alert('File không hợp lệ — cần file JSON xuất từ app này.');
        return;
      }
      // Fresh id: importing your own backup must not overwrite the original trip.
      insertTrip(duplicateTrip(parsed, parsed.name));
    };
    input.click();
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Chuyến đi của tôi</h1>
          <p className="text-sm text-slate-500">{trips.length} chuyến</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={importJson}
            title="Nhập chuyến đi từ file JSON"
            className="flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-600 active:bg-slate-100"
          >
            <Upload size={16} />
            Nhập
          </button>
          <button className={btnPrimary} onClick={() => setEditing({ mode: 'new' })}>
            <Plus size={18} />
            Chuyến mới
          </button>
          <AccountMenu />
        </div>
      </div>

      {ongoing && (
        <a
          href={tripPath(ongoing.id)}
          onClick={linkClick(tripPath(ongoing.id))}
          className="mb-4 flex items-center justify-between rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-3 text-white shadow-sm"
        >
          <div>
            <p className="text-xs opacity-90">Đang trong chuyến</p>
            <p className="font-semibold">{ongoing.name}</p>
          </div>
          <span className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-medium">
            Mở màn Hôm nay →
          </span>
        </a>
      )}

      {sorted.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="font-medium">Chưa có chuyến đi nào</p>
          <p className="mt-1 text-sm text-slate-500">
            Tạo chuyến đầu tiên, chọn ngày đi và ngày về để bắt đầu lên lịch trình.
          </p>
          <button className={`${btnPrimary} mt-4`} onClick={() => setEditing({ mode: 'new' })}>
            <Plus size={18} />
            Tạo chuyến đi
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((trip) => (
            <TripCard
              key={trip.id}
              trip={trip}
              status={tripStatus(trip, today)}
              onEdit={() => setEditing({ mode: 'edit', trip })}
              onDelete={() => setDeleting(trip)}
              onDuplicate={() => duplicateOne(trip)}
              onExport={() => exportTripJson(trip)}
            />
          ))}
        </div>
      )}

      {ongoing && <ExpenseFab trip={ongoing} />}

      {editing && (
        <TripFormDialog
          trip={editing.mode === 'edit' ? editing.trip : undefined}
          onClose={() => setEditing(null)}
          onSubmit={(values, dateMode) => {
            if (editing.mode === 'edit')
              updateTrip(editing.trip.id, (t) =>
                dateMode === 'shift' ? shiftTripDates(t, values) : updateTripInfo(t, values),
              );
            else {
              // Until sync (phase 2) the browser holds the only copy: ask it not to evict it
              // under storage pressure. Done on a user action, where browsers allow it.
              void navigator.storage?.persist?.().catch(() => {});
              navigate(tripPath(addTrip(values).id));
            }
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Xóa chuyến đi?"
        message={
          <>
            Chuyến <b className="text-slate-800">{deleting?.name}</b> cùng toàn bộ lịch trình sẽ bị
            xóa vĩnh viễn khỏi máy này.
          </>
        }
        confirmLabel="Xóa chuyến đi"
        onConfirm={() => deleting && deleteTrip(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

type CardProps = {
  trip: Trip;
  status: TripStatus;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onExport: () => void;
};

function TripCard({ trip, status, onEdit, onDelete, onDuplicate, onExport }: CardProps) {
  const activities = trip.days.flatMap((d) => d.activities);
  const planned = activities.reduce((sum, a) => sum + (a.plannedCost ?? 0), 0);
  const href = tripPath(trip.id);
  const iconBtn =
    'rounded-lg bg-white/85 p-1.5 text-slate-700 shadow-sm backdrop-blur hover:bg-white';

  return (
    <div className="relative overflow-hidden rounded-xl bg-white shadow-sm transition hover:shadow-md">
      <a href={href} onClick={linkClick(href)} className="block">
        <div className={`flex h-24 items-end bg-gradient-to-br p-3 ${gradientFor(trip.id)}`}>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[status].cls}`}>
            {STATUS[status].label}
          </span>
        </div>
        <div className="p-4">
          <div className="truncate font-semibold">{trip.name}</div>
          <div className="mt-1 flex items-center gap-1 text-sm text-slate-500">
            <CalendarDays size={14} />
            {formatDateRange(trip.startDate, trip.endDate)} · {trip.days.length} ngày
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
            <ListChecks size={14} />
            {activities.length} hoạt động
            {planned > 0 && (
              <>
                <Wallet size={14} className="ml-2" />
                Dự kiến {formatVndShort(planned)}
              </>
            )}
          </div>
        </div>
      </a>
      <div className="absolute top-2 right-2 flex gap-1.5">
        <button className={iconBtn} onClick={onEdit} title="Đổi tên / đổi ngày">
          <Pencil size={16} />
        </button>
        <button className={iconBtn} onClick={onDuplicate} title="Nhân bản chuyến đi">
          <Copy size={16} />
        </button>
        <button className={iconBtn} onClick={onExport} title="Xuất file JSON">
          <Download size={16} />
        </button>
        <button className={iconBtn} onClick={onDelete} title="Xóa chuyến đi">
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
