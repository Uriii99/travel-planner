import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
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
import { Fragment, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/Dialog';
import { btnPrimary, btnSecondary, menuItemCls } from '../../components/ui';
import { menuPlacement, useMenuKeyboard, type MenuPlacement } from '../../lib/useMenuKeyboard';
import { EmptyState } from '../../components/EmptyState';
import { InstallHint } from '../../components/InstallHint';
import { OfflineBar, SyncStatus } from '../../components/SyncStatus';
import { daysBetween, formatDateRange, todayInVietnam } from '../../lib/dates';
import { formatVndShort } from '../../lib/money';
import { linkClick, navigate, tripPath } from '../../lib/router';
import { getTripPhase } from '../../lib/tripPhase';
import { todayOrder } from '../../lib/todayLogic';
import { sortTrips, tripStatus, type TripStatus } from '../../lib/tripStatus';
import { downloadText, safeFilename } from '../../lib/download';
import { exportTripJson } from '../../lib/tripBackup';
import { Z } from '../../lib/z';
import { showToast } from '../../store/toast';
import {
  bookingLinkedExpenses,
  duplicateTrip,
  moveBookingsAndExpenses,
  unlinkDroppedActivities,
  shiftTripDates,
  updateTripInfo,
} from '../../store/tripOps';
import { useSync } from '../../store/sync';
import { useTrips } from '../../store/trips';
import type { Activity, Trip } from '../../types/trip';
import { DuplicateTripDialog } from './DuplicateTripDialog';
import { TripFormDialog } from './TripFormDialog';
import { AccountMenu } from '../../components/AccountMenu';

// Lazy: the import feature (and its worker) is not part of the app shell (GĐ5).
import ImportDialog from '../../components/LazyImportDialog';

const GRADIENTS = [
  // "Biển & hoàng hôn": flat strips in sunset, sand, palm and sea — like
  // coloured index tabs, not rainbow gradients.
  'from-brand-400 to-brand-400',
  'from-accent-400 to-accent-400',
  'from-sage-500 to-sage-500',
  'from-brand-700 to-brand-700',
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
const SKELETON_MAX_MS = 10_000;

export function TripsPage() {
  const { trips, addTrip, insertTrip, updateTrip, deleteTrip } = useTrips();
  const pulling = useSync((s) => s.pulling);
  // A first pull that never settles (captive-portal Wi-Fi: fetch neither resolves nor
  // fails) must not hide the empty state and its create button forever — the skeleton
  // gives up after SKELETON_MAX_MS (review PR #55).
  const [skeletonExpired, setSkeletonExpired] = useState(false);
  useEffect(() => {
    if (!pulling) return;
    const timer = setTimeout(() => setSkeletonExpired(true), SKELETON_MAX_MS);
    return () => clearTimeout(timer);
  }, [pulling]);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<Trip | null>(null);
  // The id, not a copy: the dialog and the duplicate read the trip as it is NOW — a pull
  // may change it while the dialog is open, and a deleted trip closes it (review PR #75).
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const duplicating = trips.find((t) => t.id === duplicatingId) ?? null;
  // The trip went away while its dialog was open: forget it, so it does not reopen if a trip
  // with the same id comes back (review PR #75).
  if (duplicatingId && !duplicating) setDuplicatingId(null);
  const [showPast, setShowPast] = useState(false);
  const today = todayInVietnam();
  const sorted = sortTrips(trips, today);
  const groups: Record<TripStatus, Trip[]> = { ongoing: [], upcoming: [], past: [] };
  for (const t of sorted) groups[tripStatus(t, today)].push(t);

  // GĐ4 utilities. Both insert a trip with brand-new ids (version 1), so it syncs as a
  // creation and can never overwrite or collide with the original.
  const duplicateOne = (
    trip: Trip,
    keep = false,
    startDate = trip.startDate,
    endDate = trip.endDate,
    shift = false,
  ) => {
    let copy = duplicateTrip(trip, undefined, { keepBookingExpenses: keep });
    if (shift) copy = moveBookingsAndExpenses(copy, daysBetween(trip.startDate, startDate));
    if (startDate !== trip.startDate || endDate !== trip.endDate)
      copy = shiftTripDates(copy, { name: copy.name, startDate, endDate, budget: copy.budget });
    copy = unlinkDroppedActivities(copy);
    insertTrip(copy);
    const kept = keep ? bookingLinkedExpenses(trip).length : 0;
    showToast(`Đã nhân bản “${trip.name}”${kept ? ` (giữ ${kept} khoản ghi chi)` : ''}.`, () =>
      deleteTrip(copy.id),
    );
  };
  const askDuplicate = (trip: Trip) => setDuplicatingId(trip.id);
  const exportOne = (trip: Trip) =>
    downloadText(`${safeFilename(trip.name)}.json`, exportTripJson(trip), 'application/json');

  const cardProps = (trip: Trip) => ({
    trip,
    onEdit: () => setEditing({ mode: 'edit', trip }),
    onDelete: () => setDeleting(trip),
    onDuplicate: () => askDuplicate(trip),
    onExport: () => exportOne(trip),
  });

  return (
    <>
      <header
        className="sticky top-0 border-b border-slate-200 bg-white/95 backdrop-blur"
        style={{ zIndex: Z.header }}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-3 max-lg:[@media(max-height:480px)]:h-10">
          <BrandMark className="h-7 w-7 shrink-0 rounded-[22%]" />
          <span className="min-w-0 flex-1 truncate font-semibold text-brand-800">
            Sổ Tay Chuyến Đi
          </span>
          <SyncStatus />
          <AccountMenu />
        </div>
        <OfflineBar />
      </header>

      <div className="mx-auto max-w-5xl px-3 py-5 pb-28">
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

        {sorted.length === 0 && pulling && !skeletonExpired ? (
          /* First sync on a new device: skeleton cards in the list's shape instead of a
             "no trips" empty state that would lie for a beat (sau phase-8; same visual
             language as StartSkeleton — grey blocks, pulse only without reduced motion). */
          <div aria-busy="true" data-testid="trips-sync-skeleton" className="space-y-3">
            <p role="status" className="sr-only">
              Đang tải dữ liệu…
            </p>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                aria-hidden="true"
                className="space-y-2.5 rounded-card border border-slate-200 bg-white p-4"
              >
                <div className="h-4 w-3/5 rounded bg-slate-200 motion-safe:animate-pulse" />
                <div className="h-3 w-2/5 rounded bg-slate-100 motion-safe:animate-pulse" />
                <div className="h-3 w-1/4 rounded bg-slate-100 motion-safe:animate-pulse" />
              </div>
            ))}
          </div>
        ) : sorted.length === 0 ? (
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

      {duplicating && (
        <DuplicateTripDialog
          key={duplicating.id}
          trip={duplicating}
          onClose={() => setDuplicatingId(null)}
          onConfirm={(keep, startDate, endDate, shift) => {
            duplicateOne(duplicating, keep, startDate, endDate, shift);
            setDuplicatingId(null);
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

/**
 * Day-progress bars (decision 1b — review round 4, owner-approved): one segment per day
 * again, but every segment is painted by that day's ACTUAL completion — the same status
 * language as the activity strip below, fed by the same data. Settled (done or skipped)
 * share = teal fill inside the pale track: all settled → solid teal, part settled → a
 * proportional fill, nothing settled (or a free day with no activities — nothing to
 * complete) → pale. Today's segment is taller (a shape cue, no colour), so colour keeps
 * one meaning everywhere: teal = settled.
 * This replaces both earlier takes: date-painted segments (past/today/future) lied about
 * completion, and the continuous bar hid the per-day resolution the owner wants to scan.
 * Segments are `flex-1` in one row — no windowing; long trips switch to a 1 px gap so a
 * 60-day trip still fits a 360 px card. Screen readers get "Ngày N trên M" (aria-label);
 * today's counts are read from the strip summary below — per-day completion of other days
 * is visual only.
 */
const DAY_DOTS_TIGHT = 20;

function DayDots({ days, todayIndex }: { days: Trip['days']; todayIndex: number }) {
  const total = days.length;
  return (
    <div
      role="img"
      aria-label={`Ngày ${todayIndex + 1} trên ${total}`}
      className={`mt-2.5 flex items-center ${total > DAY_DOTS_TIGHT ? 'gap-px' : 'gap-1'}`}
    >
      {days.map((d, i) => {
        const acts = d.activities;
        const settled = acts.filter((a) => a.status !== 'planned').length;
        const frac = acts.length === 0 ? 0 : settled / acts.length;
        // Today = a TALLER segment (shape, not colour — teal keeps its one meaning and the
        // amber ring stays gone, 138a037): on long trips it is the "you are here" mark,
        // separating the days behind from the pale days ahead (review UI-5).
        const isToday = i === todayIndex;
        return (
          <span
            key={d.id}
            aria-hidden="true"
            data-today={isToday ? '' : undefined}
            className={`relative min-w-0 flex-1 overflow-hidden rounded-full bg-slate-200 ${
              isToday ? 'h-2.5' : 'h-1.5'
            }`}
          >
            {frac > 0 && (
              <span
                className="absolute inset-y-0 left-0 rounded-full bg-brand-700"
                style={{ width: `${frac * 100}%` }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}

/**
 * Today's route strip (decision 1c, mockup `.strip`): numbered dots in the day's time order
 * (todayOrder, as on Hôm nay — review UI-5), each keeping its itinerary number. UI-4 colour revision (final, mockup-faithful): STATUS language, not the day
 * colour — done = solid teal + ✓, the next planned stop = amber fill + ring (the strip's
 * single warm accent, never colour alone), upcoming = light slate with a dark number so it
 * recedes, skipped = outlined disc with a struck number. A day-coloured strip carried no
 * information (every dot is the same day) and clashed with the palette; the status language
 * matches the day-progress bars above (teal = settled, pale = not yet).
 * The legend (StripSummary) keeps three states — the next stop counts as "chưa đi"; the
 * amber is explained by the same amber dot in front of the "Tiếp theo …" line.
 * Purely decorative (aria-hidden): the "Tiếp theo …" line below already says it in words.
 * More stops than fit: a window of up to 9 centred just before the next stop (the part of
 * the day that still matters) — a fixed prefix would bury the next stop on busy days. The
 * hidden stops are counted on their own side: "+a" before the first dot for stops already
 * behind, "+b" after the last for stops still ahead (one trailing "+N" for both read as
 * "N more to go" even when every hidden stop came before — review UI-4).
 */
const STRIP_WINDOW = 9;

function TodayStrip({
  activities,
  numberOf,
}: {
  activities: Activity[];
  numberOf: Map<string, number>;
}) {
  if (activities.length === 0) return null;
  const nextPos = activities.findIndex((a) => a.status === 'planned');
  const pivot = nextPos === -1 ? activities.length - 1 : nextPos;
  const start = Math.max(0, Math.min(pivot - 2, activities.length - STRIP_WINDOW));
  const shown = activities.slice(start, start + STRIP_WINDOW);
  const hiddenBefore = start;
  const hiddenAfter = activities.length - start - shown.length;
  return (
    <div aria-hidden="true" className="mt-3 flex items-center">
      {hiddenBefore > 0 && (
        <span
          data-strip-more="before"
          className="mr-2.5 shrink-0 rounded-chip bg-slate-100 px-1.5 py-0.5 text-caption font-semibold text-slate-500"
        >
          +{hiddenBefore}
        </span>
      )}
      {shown.map((a, i) => {
        const pos = start + i;
        const skipped = a.status === 'skipped';
        const isNext = pos === pivot && a.status === 'planned';
        return (
          <Fragment key={a.id}>
            {i > 0 && (
              <span className="h-0 min-w-1 flex-1 border-t-2 border-dashed border-slate-200" />
            )}
            <span
              className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                skipped
                  ? 'border-2 border-dashed border-slate-400 bg-white text-slate-400'
                  : isNext
                    ? 'bg-accent-400 text-accent-950'
                    : a.status === 'done'
                      ? 'bg-brand-700 text-white'
                      : 'bg-slate-200 text-slate-600'
              } ${isNext ? 'ring-2 ring-offset-1 ring-accent-500' : ''}`}
            >
              {a.status === 'done' ? (
                <Check size={12} strokeWidth={3} />
              ) : (
                <span className={skipped ? 'line-through' : ''}>
                  {numberOf.get(a.id) ?? pos + 1}
                </span>
              )}
            </span>
          </Fragment>
        );
      })}
      {hiddenAfter > 0 && (
        <span
          data-strip-more="after"
          className="ml-2.5 shrink-0 rounded-chip bg-slate-100 px-1.5 py-0.5 text-caption font-semibold text-slate-500"
        >
          +{hiddenAfter}
        </span>
      )}
    </div>
  );
}

/**
 * The strip's text companion: exact counts in words, in the same three-state language
 * (đã đi / chưa đi / bỏ qua). Out-of-order check-offs are legitimate — without numbers the
 * decorative strip alone reads "scrambled" on such days; the counts both explain the mix at
 * a glance and double as the strip's legend (same colours) and its accessible equivalent.
 */
function StripSummary({ activities }: { activities: Activity[] }) {
  const done = activities.filter((a) => a.status === 'done').length;
  const skipped = activities.filter((a) => a.status === 'skipped').length;
  const left = activities.length - done - skipped; // "chưa đi" includes the next stop
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-slate-500">
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-brand-700" />
        Đã đi {done}
      </span>
      <span className="inline-flex items-center gap-1">
        {/* slate-200 alone is ~1.2:1 on white — the border keeps the swatch visible. */}
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full border border-slate-400 bg-slate-200"
        />
        Chưa đi {left}
      </span>
      <span className="inline-flex items-center gap-1">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full border border-dashed border-slate-400 bg-white"
        />
        Bỏ qua {skipped}
      </span>
    </p>
  );
}

/** The trip happening now: day N/M, next planned activity today, spent so far, big CTA. */
function OngoingCard(props: CardProps) {
  const { trip } = props;
  const phase = getTripPhase(trip);
  const dayIndex = phase.phase === 'during' ? phase.dayIndex : 0;
  const day = trip.days.find((d) => phase.phase === 'during' && d.date === phase.date);
  // The card reads the day in the SAME order as Hôm nay and its out-of-order guard:
  // todayOrder (start time, untimed last) — review UI-5: the raw list order (after a
  // drag-reorder) made the card's "Tiếp theo" and strip disagree with the Hôm nay screen.
  // "Tiếp theo" = the first still-planned entry in that order (no wall-clock mixing — an
  // untimed entry can never be "past", and a timed one not yet checked off is still next).
  // Dots keep their itinerary number (the badge on Lịch trình), so a stop is the same
  // number on every screen.
  const ordered = day ? todayOrder(day.activities).map((i) => day.activities[i]!) : [];
  const numberOf = new Map(day?.activities.map((a, i) => [a.id, i + 1]));
  const next = ordered.find((a) => a.status === 'planned');
  const href = tripPath(trip.id);
  const descId = useId();
  return (
    <div className="relative">
      {/* F7: the WHOLE card is one link (like the upcoming/past cards) — the "Xem lịch hôm
          nay" button look is a span inside it, so nothing interactive is ever nested. The
          aria-label keeps the accessible name short ("trip — ngày N trên M") instead of
          the entire card text; the ⋯ menu is a sibling outside the link. The aria-label
          replaces the computed name, so the next stop and the amount spent are linked back
          as the description (review UI-4) — still announced, without the decorative bits. */}
      <a
        href={href}
        onClick={linkClick(href)}
        aria-label={`${trip.name} — ngày ${dayIndex + 1} trên ${trip.days.length}`}
        aria-describedby={`${descId}-next ${descId}-spent`}
        className="group block rounded-card border border-brand-200 bg-white p-4 shadow-sm outline-none transition hover:shadow-md focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
      >
        <div className="flex items-center justify-between gap-2 pr-9">
          <p className="min-w-0 truncate text-lg font-semibold">{trip.name}</p>
          <ChevronRight
            size={20}
            aria-hidden="true"
            className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-brand-700"
          />
        </div>
        <p className="text-sm text-slate-500">
          Ngày {dayIndex + 1}/{trip.days.length} · {formatDateRange(trip.startDate, trip.endDate)}
        </p>
        <DayDots days={trip.days} todayIndex={dayIndex} />
        {day && <TodayStrip activities={ordered} numberOf={numberOf} />}
        {day && day.activities.length > 0 && <StripSummary activities={day.activities} />}
        <p id={`${descId}-next`} className="mt-2.5 text-sm text-slate-700">
          {next ? (
            <>
              {/* Same amber as the strip's next dot — the key to that colour (review UI-4:
                  the 3-state legend does not list it). Decorative; the words carry it. */}
              <span
                aria-hidden="true"
                data-next-key=""
                className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-accent-400 align-middle ring-2 ring-accent-500 ring-offset-1"
              />
              Tiếp theo <b className="tabular-nums">{next.startTime ?? 'trong ngày'}</b> ·{' '}
              {next.title}
            </>
          ) : (
            'Không còn hoạt động nào hôm nay'
          )}
        </p>
        <div className="mt-3.5 flex items-center justify-between gap-3">
          <span className="flex min-h-11 items-center rounded-btn bg-accent-400 px-4 font-semibold text-accent-950 group-hover:bg-accent-500">
            Xem lịch hôm nay →
          </span>
          <span id={`${descId}-spent`} className="text-sm text-slate-500">
            Đã chi <b className="text-slate-800 tabular-nums">{formatVndShort(spent(trip))}</b>
          </span>
        </div>
      </a>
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
        className={`block rounded-card outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 ${status === 'past' ? 'opacity-90' : ''}`}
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
                <span className="rounded-full bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">
                  còn {phase.daysUntil} ngày
                </span>
              )}
              <span className="flex items-center gap-1 text-slate-500">
                <ListChecks size={14} />
                {activities.length} hoạt động
              </span>
              {trip.checklist.length > 0 && (
                <span className="text-slate-500">
                  chuẩn bị {packed}/{trip.checklist.length}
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
