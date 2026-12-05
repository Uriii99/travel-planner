import {
  CalendarDays,
  ChevronDown,
  Copy,
  Download,
  ListChecks,
  MoreVertical,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { Suspense, useCallback, useId, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/Dialog';
import { btnPrimary, btnSecondary, menuItemCls } from '../../components/ui';
import { menuPlacement, useMenuKeyboard, type MenuPlacement } from '../../lib/useMenuKeyboard';
import { EmptyState } from '../../components/EmptyState';
import { InstallHint } from '../../components/InstallHint';
import { OfflineBar, SyncStatus } from '../../components/SyncStatus';
import { formatDateRange, todayInVietnam } from '../../lib/dates';
import { formatVndShort } from '../../lib/money';
import { linkClick, navigate, tripPath } from '../../lib/router';
import { getTripPhase } from '../../lib/tripPhase';
import { sortTrips, tripStatus, type TripStatus } from '../../lib/tripStatus';
import { downloadText, safeFilename } from '../../lib/download';
import { exportTripJson } from '../../lib/tripBackup';
import { Z } from '../../lib/z';
import { showToast } from '../../store/toast';
import { duplicateTrip, shiftTripDates, updateTripInfo } from '../../store/tripOps';
import { useTrips } from '../../store/trips';
import type { Trip } from '../../types/trip';
import { TripFormDialog } from './TripFormDialog';
import { AccountMenu } from '../../components/AccountMenu';
import { ExpenseFab } from '../expenses/ExpenseFab';

// Lazy: the import feature (and its worker) is not part of the app shell (GĐ5).
import ImportDialog from '../../components/LazyImportDialog';

const GRADIENTS = [
  // "Biển & hoàng hôn": flat strips in sunset, sand, palm and sea — like
  // coloured index tabs, not rainbow gradients.
  'from-tomato-500 to-tomato-500',
  'from-accent-400 to-accent-400',
  'from-sage-500 to-sage-500',
  'from-brand-600 to-brand-600',
  'from-tomato-300 to-tomato-300',
];

/** Stable colour per trip so cards don't change colour when the list is re-sorted. */
const gradientFor = (id: string) =>
  GRADIENTS[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % GRADIENTS.length]!;

const spent = (t: Trip) => t.expenses.reduce((s, e) => s + e.amount, 0);

type Editing = { mode: 'new' } | { mode: 'edit'; trip: Trip } | null;

/**
 * "Kế hoạch của tôi" (GĐ 6 UI-1, spec §4): trips grouped by phase — the ongoing trip as a
 * big card with a shortcut to "Hôm nay", upcoming with a countdown, past ones collapsed.
 * Secondary actions live in a ⋯ menu per card.
 */
export function TripsPage() {
  const { trips, addTrip, insertTrip, updateTrip, deleteTrip } = useTrips();
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const [showPast, setShowPast] = useState(false);
  const today = todayInVietnam();
  const sorted = sortTrips(trips, today);
  const groups: Record<TripStatus, Trip[]> = { ongoing: [], upcoming: [], past: [] };
  for (const t of sorted) groups[tripStatus(t, today)].push(t);
  const ongoing = groups.ongoing[0];

  // GĐ4 utilities. Both insert a trip with brand-new ids (version 1), so it syncs as a
  // creation and can never overwrite or collide with the original.
  const duplicateOne = (trip: Trip) => {
    const copy = duplicateTrip(trip);
    insertTrip(copy);
    showToast(`Đã nhân bản “${trip.name}”.`, () => deleteTrip(copy.id));
  };
  const exportOne = (trip: Trip) =>
    downloadText(`${safeFilename(trip.name)}.json`, exportTripJson(trip), 'application/json');

  const cardProps = (trip: Trip) => ({
    trip,
    onEdit: () => setEditing({ mode: 'edit', trip }),
    onDelete: () => setDeleting(trip),
    onDuplicate: () => duplicateOne(trip),
    onExport: () => exportOne(trip),
  });

  return (
    <>
      <header
        className="sticky top-0 border-b border-slate-200 bg-white/95 backdrop-blur"
        style={{ zIndex: Z.header }}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4 max-lg:[@media(max-height:480px)]:h-10">
          <BrandMark className="h-7 w-7 shrink-0 rounded-[22%]" />
          <span className="min-w-0 flex-1 truncate font-semibold text-brand-800">
            Sổ Tay Kế Hoạch
          </span>
          <SyncStatus />
          <AccountMenu />
        </div>
        <OfflineBar />
      </header>

      <div className="mx-auto max-w-5xl px-4 py-5 pb-28">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-display font-bold">Kế hoạch của tôi</h1>
            <p className="text-sm text-slate-500">{trips.length} kế hoạch</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setImporting(true)}
              title="Nhập lịch trình từ Google Sheet, Excel, Word, văn bản hoặc file sao lưu JSON"
              className={btnSecondary}
            >
              <Upload size={16} />
              Nhập
            </button>
            <button className={btnPrimary} onClick={() => setEditing({ mode: 'new' })}>
              <Plus size={18} />
              Kế hoạch mới
            </button>
          </div>
        </div>

        <InstallHint />

        {sorted.length === 0 ? (
          <EmptyState
            icon={NotebookPen}
            title="Chưa có kế hoạch nào"
            hint="Tạo kế hoạch mới, hoặc nhập lịch trình bạn đã có trong Google Sheet / Excel / Word."
            actions={
              <>
                <button className={btnPrimary} onClick={() => setEditing({ mode: 'new' })}>
                  <Plus size={18} />
                  Tạo kế hoạch
                </button>
                <button className={btnSecondary} onClick={() => setImporting(true)}>
                  <Upload size={16} />
                  Nhập từ Google Sheet / Excel
                </button>
              </>
            }
          />
        ) : (
          <div className="space-y-7">
            {groups.ongoing.length > 0 && (
              <section aria-labelledby="g-ongoing">
                <SectionTitle id="g-ongoing">Đang đi</SectionTitle>
                <div className="space-y-3">
                  {groups.ongoing.map((t) => (
                    <OngoingCard key={t.id} {...cardProps(t)} />
                  ))}
                </div>
              </section>
            )}
            {groups.upcoming.length > 0 && (
              <section aria-labelledby="g-upcoming">
                <SectionTitle id="g-upcoming">Sắp tới</SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {groups.upcoming.map((t) => (
                    <TripCard key={t.id} {...cardProps(t)} status="upcoming" />
                  ))}
                </div>
              </section>
            )}
            {groups.past.length > 0 && (
              <section aria-labelledby="g-past">
                <button
                  type="button"
                  onClick={() => setShowPast((v) => !v)}
                  aria-expanded={showPast}
                  className="mb-3 flex items-center gap-1 text-xs font-semibold tracking-wide text-slate-500 uppercase hover:text-slate-700"
                  id="g-past"
                >
                  Đã qua ({groups.past.length})
                  <ChevronDown size={14} className={showPast ? 'rotate-180' : ''} />
                </button>
                {showPast && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {groups.past.map((t) => (
                      <TripCard key={t.id} {...cardProps(t)} status="past" />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {ongoing && <ExpenseFab trip={ongoing} />}

      {importing && (
        <Suspense fallback={null}>
          <ImportDialog onClose={() => setImporting(false)} />
        </Suspense>
      )}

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
              // Ask the browser not to evict local data under storage pressure. Done on a
              // user action, where browsers allow it.
              void navigator.storage?.persist?.().catch(() => {});
              navigate(tripPath(addTrip(values).id));
            }
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Xóa kế hoạch?"
        message={
          <>
            Kế hoạch <b className="text-slate-800">{deleting?.name}</b> cùng toàn bộ lịch trình, đặt
            chỗ và chi tiêu sẽ bị xóa trên mọi thiết bị.
          </>
        }
        confirmLabel="Xóa kế hoạch"
        onConfirm={() => deleting && deleteTrip(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="mb-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">
      {children}
    </h2>
  );
}

type CardProps = {
  trip: Trip;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onExport: () => void;
};

/** The trip happening now: day N/M, next planned activity today, spent so far, big CTA. */
function OngoingCard(props: CardProps) {
  const { trip } = props;
  const phase = getTripPhase(trip);
  const dayIndex = phase.phase === 'during' ? phase.dayIndex : 0;
  const day = trip.days.find((d) => phase.phase === 'during' && d.date === phase.date);
  // "Tiếp theo" = the first still-planned entry in the traveller's own ordering of the day
  // (no mixing with wall-clock time — an untimed entry can never be "past", and a timed
  // one the user hasn't checked off is still genuinely next on their list).
  const next = day?.activities.find((a) => a.status === 'planned');
  const href = tripPath(trip.id);
  return (
    <div className="relative rounded-card border border-brand-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2 pr-9">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{trip.name}</p>
          <p className="text-sm text-slate-500">
            Ngày {dayIndex + 1}/{trip.days.length} · {formatDateRange(trip.startDate, trip.endDate)}
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-700">
        {next ? (
          <>
            Tiếp theo <b className="tabular-nums">{next.startTime ?? 'trong ngày'}</b> ·{' '}
            {next.title}
          </>
        ) : (
          'Không còn hoạt động nào hôm nay'
        )}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3">
        <a
          href={href}
          onClick={linkClick(href)}
          className="flex min-h-11 items-center rounded-btn bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
        >
          Xem lịch hôm nay →
        </a>
        <span className="text-sm text-slate-500">
          Đã chi <b className="text-slate-800 tabular-nums">{formatVndShort(spent(trip))}</b>
        </span>
      </div>
      <CardMenu {...props} />
    </div>
  );
}

function TripCard(props: CardProps & { status: 'upcoming' | 'past' }) {
  const { trip, status } = props;
  const activities = trip.days.flatMap((d) => d.activities);
  const planned = activities.reduce((sum, a) => sum + (a.plannedCost ?? 0), 0);
  const href = tripPath(trip.id);
  const phase = getTripPhase(trip);
  const packed = trip.checklist.filter((c) => c.checked).length;

  return (
    <div className="relative rounded-card bg-white shadow-sm transition hover:shadow-md">
      {/* Past trips fade their CONTENT, not the card: opacity on the card made a stacking
          context that trapped the ⋯ menu's z-index under the next card (review UI-3). */}
      <a
        href={href}
        onClick={linkClick(href)}
        className={`block ${status === 'past' ? 'opacity-90' : ''}`}
      >
        {/* No overflow-hidden on the card — it clipped the ⋯ menu (review UI-1 #1);
            the strip carries the rounding instead. */}
        <div className={`h-3 rounded-t-xl bg-gradient-to-r ${gradientFor(trip.id)}`} />
        <div className="p-4 pr-12">
          <div className="truncate font-semibold">{trip.name}</div>
          <div className="mt-1 flex items-center gap-1 text-sm text-slate-500">
            <CalendarDays size={14} />
            {formatDateRange(trip.startDate, trip.endDate)} · {trip.days.length} ngày
          </div>
          {status === 'upcoming' ? (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {phase.phase === 'before' && (
                <span className="rounded-full bg-tomato-50 px-2 py-0.5 text-xs font-medium text-tomato-700">
                  còn {phase.daysUntil} ngày
                </span>
              )}
              <span className="flex items-center gap-1 text-slate-500">
                <ListChecks size={14} />
                {activities.length} hoạt động
              </span>
              {trip.checklist.length > 0 && (
                <span className="text-slate-500">
                  hành lý {packed}/{trip.checklist.length}
                </span>
              )}
              {planned > 0 && (
                <span className="flex items-center gap-1 text-slate-500">
                  <Wallet size={14} />
                  {formatVndShort(planned)}
                </span>
              )}
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-1 text-sm text-slate-500">
              <Wallet size={14} />
              Đã chi {formatVndShort(spent(trip))}
            </div>
          )}
        </div>
      </a>
      <CardMenu {...props} />
    </div>
  );
}

/** ⋯ menu instead of four icons on every card (spec §4). */
function CardMenu({ trip, onEdit, onDelete, onDuplicate, onExport }: CardProps) {
  const [open, setOpen] = useState(false);
  // Last card above the bottom edge: open upwards so "Xóa kế hoạch" is never off-screen.
  const [place, setPlace] = useState<MenuPlacement>({ up: false, maxH: 'max-h-80' });
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const onClose = useCallback(() => setOpen(false), []);
  useMenuKeyboard({ open, onClose, rootRef, triggerRef });
  const toggle = () => {
    // Sticky header on top; the "Kế hoạch mới" FAB on phones below.
    if (!open) setPlace(menuPlacement(triggerRef.current, { top: 72, bottom: 88 }));
    setOpen((o) => !o);
  };
  const item = `${menuItemCls('default')} items-center`;
  const pick = (fn: () => void) => {
    // Focus ⋯ before the item unmounts so a dialog opened by fn returns focus here.
    triggerRef.current?.focus({ preventScroll: true });
    setOpen(false);
    fn();
  };
  return (
    <div ref={rootRef} className="absolute top-2 right-2">
      <button
        type="button"
        onClick={toggle}
        ref={triggerRef}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-label={`Thao tác với “${trip.name}”`}
        className="flex h-9 w-9 items-center justify-center rounded-chip text-slate-500 hover:bg-slate-100"
      >
        <MoreVertical size={18} />
      </button>
      {open && (
        <div
          role="menu"
          id={menuId}
          aria-label={`Thao tác với “${trip.name}”`}
          style={{ zIndex: Z.cardMenu }}
          className={`absolute right-0 ${place.up ? 'bottom-full mb-1' : 'top-full mt-1'} ${place.maxH} w-52 overflow-y-auto rounded-card border border-slate-200 bg-white p-1 shadow-lg`}
        >
          <button type="button" role="menuitem" className={item} onClick={() => pick(onEdit)}>
            <Pencil size={16} /> Đổi tên / đổi ngày
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => pick(onDuplicate)}>
            <Copy size={16} /> Nhân bản
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => pick(onExport)}>
            <Download size={16} /> Xuất file JSON
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${menuItemCls('danger')} items-center text-red-600`}
            onClick={() => pick(onDelete)}
          >
            <Trash2 size={16} /> Xóa kế hoạch
          </button>
        </div>
      )}
    </div>
  );
}
