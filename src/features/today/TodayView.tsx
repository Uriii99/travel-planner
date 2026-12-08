import {
  Bed,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  ListChecks,
  MapPin,
  Navigation,
  Plane,
  SkipForward,
  Train,
  Bus,
  Car,
  Hotel,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { spreadAll } from '../../lib/bookingSpread';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatDayMonth, formatTimeRange, weekdayVi } from '../../lib/dates';
import { HERO_AMBER_CLS, TAPE_CLS } from '../../components/ui';
import { Dialog } from '../../components/Dialog';
import { directionsUrl, isGoogleMapsUrl, isShortMapsUrl } from '../../lib/maps';
import { formatVnd } from '../../lib/money';
import {
  activitySummary,
  currentIndex,
  expensesOn,
  firstOfNextDay,
  formatCountdown,
  formatLate,
  lateMinutes,
  minutesOf,
  moveTargets,
  pickNext,
  sumExpenses,
  todayOrder,
  vietnamMinutes,
  type NextKind,
} from '../../lib/todayLogic';
import { getTripPhase } from '../../lib/tripPhase';
import { useNow } from '../../lib/useNow';
import { moveActivityToDay, updateActivity } from '../../store/tripOps';
import { showToast } from '../../store/toast';
import { useTrips } from '../../store/trips';
import { safeHttpUrl } from '../../lib/url';
import type { Activity, Booking, Trip } from '../../types/trip';
import { CategoryChip } from '../itinerary/ActivityCard';
import { BookingEventCard } from '../bookings/BookingEventCard';
import { bookingEventsOn, mergeTimeline } from '../bookings/bookingTimeline';

const BOOKING_ICON = {
  flight: Plane,
  train: Train,
  bus: Bus,
  hotel: Hotel,
  rental: Car,
  other: Bed,
} as const;

/**
 * The "Hôm nay" screen — designed for the trip itself: big one-thumb buttons, everything
 * computable offline from the device clock in Asia/Ho_Chi_Minh.
 */
export function TodayView({
  trip,
  onLogExpense,
  onOpenExpenses,
  onOpenBooking,
}: {
  trip: Trip;
  onLogExpense: (activity: Activity) => void;
  onOpenExpenses: () => void;
  /** Tap on a booking row: open its edit form (TripPage hosts it). */
  onOpenBooking?: (bookingId: string) => void;
}) {
  const now = useNow();
  const phase = getTripPhase(trip, now);
  if (phase.phase === 'before') return <Before trip={trip} daysUntil={phase.daysUntil} />;
  if (phase.phase === 'after') return <After trip={trip} onOpenExpenses={onOpenExpenses} />;
  return (
    <During
      trip={trip}
      dayIndex={phase.dayIndex}
      date={phase.date}
      now={now}
      onLogExpense={onLogExpense}
      onOpenBooking={onOpenBooking}
    />
  );
}

/* ---------------------------------- before ---------------------------------- */

function Before({ trip, daysUntil }: { trip: Trip; daysUntil: number }) {
  const upcoming = [...trip.bookings]
    .filter(
      // Before-phase means today < startDate, so >= startDate already covers "sắp tới"
      // without also dragging in bookings dated after the trip ends (review 1.6).
      (b) => b.start.slice(0, 10) >= trip.startDate,
    )
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, 4);
  const total = trip.checklist.length;
  const checked = trip.checklist.filter((c) => c.checked).length;
  const firstDay = trip.days[0];

  return (
    <div className="space-y-4">
      <section className={`${HERO_AMBER_CLS} p-5`}>
        <span aria-hidden="true" className={TAPE_CLS} />
        <p className="text-sm opacity-90">{trip.name}</p>
        <p className="mt-1 text-3xl font-bold">
          {daysUntil === 1 ? 'Ngày mai khởi hành!' : `Còn ${daysUntil} ngày`}
        </p>
        <p className="mt-1 text-sm opacity-90">
          {formatDayMonth(trip.startDate)} · {weekdayVi(trip.startDate)}
        </p>
      </section>

      {total > 0 && (
        <section className="rounded-card border border-sage-200 bg-sage-50 p-4">
          <h2 className="flex items-center gap-2 font-medium">
            <SectionIcon icon={ListChecks} cls="bg-sage-500 text-white" /> Chuẩn bị
          </h2>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-sage-200">
            <div
              className="h-full rounded-full bg-sage-500 transition-all"
              style={{ width: `${Math.round((checked / total) * 100)}%` }}
            />
          </div>
          <p className="mt-1.5 text-sm text-slate-500">
            {checked}/{total} món{checked === total ? ' — xong hết, sẵn sàng!' : ''}
          </p>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="rounded-card border border-brand-100 bg-brand-50 p-4">
          <h2 className="flex items-center gap-2 font-medium">
            <SectionIcon icon={CalendarClock} cls="bg-brand-700 text-white" /> Đặt chỗ sắp tới
          </h2>
          <ul className="mt-2 space-y-2">
            {upcoming.map((b) => (
              <BookingRow key={b.id} booking={b} />
            ))}
          </ul>
        </section>
      )}

      {firstDay && firstDay.activities.length > 0 && (
        <section className="rounded-card border border-accent-200 bg-accent-50 p-4">
          <h2 className="flex items-center gap-2 font-medium">
            <SectionIcon icon={MapPin} cls="bg-accent-400 text-accent-950" /> Ngày đầu tiên
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {firstDay.activities.slice(0, 5).map((a, i, shown) => (
              <li key={a.id} className="flex items-center gap-2 text-slate-600">
                {/* A time column only when some activity has a time — a column of "—"
                    pushed every title 5 rem to the right for nothing. */}
                {shown.some((x) => x.startTime) ? (
                  <span className="w-20 shrink-0 text-xs text-slate-500 tabular-nums">
                    {formatTimeRange(a.startTime, a.endTime) || '—'}
                  </span>
                ) : (
                  <span className="w-5 shrink-0 text-xs text-slate-500 tabular-nums">{i + 1}.</span>
                )}
                <span className="truncate">{a.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BookingRow({ booking: b }: { booking: Booking }) {
  const Icon = BOOKING_ICON[b.type] ?? Bed;
  return (
    <li className="flex items-center gap-3 rounded-card bg-white/80 px-3 py-2.5">
      <Icon size={17} className="shrink-0 text-slate-500" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{b.title}</p>
        <p className="text-xs text-slate-500">
          {/* Same date style as everywhere else ("Thứ 6 11/12 · 08:00"), not raw ISO. */}
          {weekdayVi(b.start.slice(0, 10))} {formatDayMonth(b.start.slice(0, 10))}
          {b.start.slice(11, 16) ? ` · ${b.start.slice(11, 16)}` : ''}
          {b.code ? ` · ${b.code}` : ''}
        </p>
      </div>
      {b.cost != null && (
        <span className="text-xs font-medium text-slate-500">{formatVnd(b.cost)}</span>
      )}
    </li>
  );
}

/** Small coloured tile behind a section icon — the notebook's tabbed-divider look. */
function SectionIcon({ icon: Icon, cls }: { icon: LucideIcon; cls: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-7 items-center justify-center rounded-chip ${cls}`}
    >
      <Icon size={15} />
    </span>
  );
}

/* ---------------------------------- during ---------------------------------- */

function During({
  trip,
  dayIndex,
  date,
  now,
  onLogExpense,
  onOpenBooking,
}: {
  trip: Trip;
  dayIndex: number;
  date: string;
  now: Date;
  onLogExpense: (activity: Activity) => void;
  onOpenBooking?: (bookingId: string) => void;
}) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const update = (fn: (t: Trip) => Trip) => updateTrip(trip.id, fn);
  const [pending, setPending] = useState<{ activity: Activity; status: 'done' | 'skipped' } | null>(
    null,
  );
  // Lookup by date, not array index — days can be sparse/reordered after edits (review 1.6).
  const day = trip.days.find((d) => d.date === date) ?? trip.days[dayIndex];
  const nowMin = vietnamMinutes(now);
  // Spread entries count their share for the day, like the Chi tiêu tab's "Hôm nay".
  const todaySpend = useMemo(
    () => sumExpenses(expensesOn(spreadAll(trip.expenses), date)),
    [trip.expenses, date],
  );
  // Today's bookings join the remaining list by time (owner decision 2, mockup
  // booking-timeline.html) but never count toward progress, never become "Tiếp theo"
  // and never move to "Đã xong" — they have no tick.
  const events = bookingEventsOn(trip.bookings, date);

  if (!day)
    return <p className="py-10 text-center text-slate-500">Không có dữ liệu ngày hôm nay.</p>;

  const acts = day.activities;
  const current = currentIndex(acts, nowMin);
  const next = pickNext(acts, nowMin);
  const doneCount = acts.filter((a) => a.status === 'done').length;
  const order = todayOrder(acts);
  const rest = order.filter((i) => acts[i]!.status === 'planned' && i !== next?.index);
  const finished = order.filter((i) => acts[i]!.status !== 'planned');
  // rest is already in time order (todayOrder), so merging places each booking right
  // after the last remaining activity that starts at or before it.
  const restItems = mergeTimeline(
    rest.map((i) => acts[i]!),
    events,
  );

  // Status changes are instant + undoable (spec §1.2 rule 5) instead of silently flipping.
  // Out-of-order guard (review round 3 — the strip must read like the progress bar, one
  // direction only): ticking an activity done/skipped while earlier same-day entries are
  // still planned first asks how to settle those — one extra tap, reality can still win
  // ("chỉ cái này") because travel genuinely deviates from plans.
  const applyStatuses = (changes: { id: string; status: Activity['status'] }[], label: string) => {
    const before = new Map(acts.map((x) => [x.id, x.status]));
    update((t) => changes.reduce((nt, c) => updateActivity(nt, c.id, { status: c.status }), t));
    if (!label) return; // the undo path restores quietly — no toast for reverting
    // Undo restores only entries that still carry the status this batch set — a later
    // change (re-ticked card, sync from another device) is never overwritten (review UI-5:
    // a batch can now cover several entries).
    const statusIn = (t: Trip, id: string) =>
      t.days.flatMap((d) => d.activities).find((x) => x.id === id)?.status;
    showToast(label, () =>
      update((t) =>
        changes.reduce(
          (nt, c) =>
            statusIn(nt, c.id) === c.status
              ? updateActivity(nt, c.id, { status: before.get(c.id) ?? 'planned' })
              : nt,
          t,
        ),
      ),
    );
  };

  // "Earlier" = a STRICTLY earlier start time, as this screen orders the day (todayOrder:
  // by start time, untimed last) — review UI-5: the raw list order could name (and
  // settle) tonight's stop when ticking this morning's after a drag-reorder, and two
  // parallel options at the same time are not "before" one another. An untimed entry
  // ("trong ngày") has no place in the sequence: it neither asks nor is swept up.
  const earlierPlannedOf = (a: Activity) => {
    if (!a.startTime) return [];
    const at = minutesOf(a.startTime);
    return order
      .map((i) => acts[i]!)
      .filter((x) => x.status === 'planned' && x.startTime && minutesOf(x.startTime) < at);
  };

  // The dialog works on the LIVE entry, not the snapshot taken when it opened (review
  // UI-5): if it was deleted, settled elsewhere (sync, undo) or nothing earlier is left
  // pending, the question is moot — close it without touching anything.
  const live = pending ? acts.find((x) => x.id === pending.activity.id) : undefined;
  const asking = !!live && live.status === 'planned' && earlierPlannedOf(live).length > 0;
  if (pending && !asking) setPending(null); // render-phase reset (React-sanctioned pattern)

  const settle = (mode: 'all-done' | 'all-skipped' | 'only') => {
    if (!pending || !live || !asking) return;
    const a = live;
    const { status } = pending;
    const earlier = earlierPlannedOf(a);
    const changes = [
      ...(mode === 'only'
        ? []
        : earlier.map((x) => ({
            id: x.id,
            status: (mode === 'all-done' ? 'done' : 'skipped') as Activity['status'],
          }))),
      { id: a.id, status },
    ];
    setPending(null);
    const base = `${status === 'done' ? 'Đã đi' : 'Đã bỏ qua'}: ${a.title}`;
    applyStatuses(changes, changes.length > 1 ? `${base} (+${changes.length - 1} trước đó)` : base);
  };

  const setStatus = (a: Activity, status: Activity['status']) => {
    if (status === 'planned') {
      // The undo path — never intercepted.
      applyStatuses([{ id: a.id, status }], '');
      return;
    }
    if (earlierPlannedOf(a).length > 0) {
      setPending({ activity: a, status });
      return;
    }
    applyStatuses(
      [{ id: a.id, status }],
      `${status === 'done' ? 'Đã đi' : 'Đã bỏ qua'}: ${a.title}`,
    );
  };

  const card = (i: number) => {
    const a = acts[i]!;
    return (
      <TodayCard
        key={a.id}
        activity={a}
        trip={trip}
        isCurrent={i === current}
        late={lateMinutes(a, nowMin)}
        onStatus={(status) => setStatus(a, status)}
        currentDayId={day.id}
        todayDate={date}
        onMoveDay={(toDayId) => update((t) => moveActivityToDay(t, a.id, toDayId))}
        onJournal={(journal) => update((t) => updateActivity(t, a.id, { journal }))}
        onLogExpense={() => onLogExpense(a)}
      />
    );
  };

  return (
    <div className="space-y-3">
      <section className={`${HERO_AMBER_CLS} p-4`}>
        <span aria-hidden="true" className={TAPE_CLS} />
        <p className="text-sm opacity-90">
          Ngày {dayIndex + 1}/{trip.days.length} · {weekdayVi(date)} {formatDayMonth(date)}
        </p>
        <div className="mt-1 flex items-end justify-between">
          <p className="text-lg font-semibold">
            {doneCount}/{acts.length} hoạt động đã đi
          </p>
          <p className="flex items-center gap-1 text-sm tabular-nums">
            <Wallet size={14} /> {formatVnd(todaySpend)}
          </p>
        </div>
        {events.length > 0 && (
          <p className="mt-0.5 text-xs opacity-90">Đặt chỗ không tính vào tiến độ</p>
        )}
      </section>

      {next && (
        <NextCard
          activity={acts[next.index]!}
          kind={next.kind}
          minutesUntil={next.minutesUntil}
          late={lateMinutes(acts[next.index]!, nowMin)}
          onStatus={(status) => setStatus(acts[next.index]!, status)}
          onLogExpense={() => onLogExpense(acts[next.index]!)}
        />
      )}

      {!next && acts.length > 0 && (
        <DayDone trip={trip} date={date} dayNumber={dayIndex + 1} spent={todaySpend} />
      )}

      {acts.length === 0 && (
        <p className="rounded-card border-2 border-dashed py-8 text-center text-sm text-slate-500">
          Hôm nay chưa có hoạt động nào — ngày tự do!
        </p>
      )}

      {restItems.length > 0 && (
        <section aria-labelledby="today-rest" className="space-y-2">
          <h2
            id="today-rest"
            className="text-xs font-semibold tracking-wide text-slate-500 uppercase"
          >
            {rest.length > 0 ? `Còn lại hôm nay (${rest.length})` : 'Đặt chỗ hôm nay'}
          </h2>
          {restItems.map((item) =>
            item.kind === 'activity' ? (
              card(rest[item.index]!)
            ) : (
              <BookingEventCard
                key={item.event.key}
                event={item.event}
                withMark
                showTime
                // Behind us = a "Đã qua" tag; the row stays where it is (decision 2).
                past={!!item.event.time && minutesOf(item.event.time) < nowMin}
                onOpen={() => onOpenBooking?.(item.event.booking.id)}
              />
            ),
          )}
        </section>
      )}

      {finished.length > 0 && <Finished count={finished.length}>{finished.map(card)}</Finished>}

      {/* Out-of-order guard: one quick tap settles the earlier still-planned entries so the
          day's strip keeps reading in one direction — but "chỉ cái này" stays available
          because real travel does deviate from the plan. */}
      <Dialog open={asking} onClose={() => setPending(null)} title="Hoạt động trước đó chưa xử lý">
        {pending && live && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              <b>{live.title}</b> sẽ được đánh dấu{' '}
              <b>{pending.status === 'done' ? 'Đã đi' : 'Bỏ qua'}</b>. Còn{' '}
              <b>{earlierPlannedOf(live).length}</b> hoạt động trước đó trong hôm nay chưa xử lý —
              xử lý luôn thể nào?
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => settle('all-done')}
                className="flex min-h-12 w-full items-center justify-center rounded-btn bg-sage-600 font-semibold text-white active:bg-sage-700"
              >
                Trước đó cũng đã đi hết
              </button>
              <button
                type="button"
                onClick={() => settle('all-skipped')}
                className="flex min-h-12 w-full items-center justify-center rounded-btn border border-field font-medium text-slate-700 active:bg-slate-100"
              >
                Trước đó bỏ qua hết
              </button>
              {/* Keyboard default = the SAFE choice (review UI-5): a stray Enter changes
                  only the activity the user tapped, never several at once. */}
              <button
                type="button"
                data-autofocus
                onClick={() => settle('only')}
                className="flex min-h-12 w-full items-center justify-center rounded-btn text-sm font-medium text-brand-700 active:bg-brand-50"
              >
                Chỉ đánh dấu hoạt động này
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

/** Done / skipped activities, collapsed so the day's remaining work stays on top. */
function Finished({ count, children }: { count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 items-center gap-1 text-xs font-semibold tracking-wide text-slate-500 uppercase"
      >
        Đã xong ({count})
        <ChevronDown size={14} className={open ? 'rotate-180' : ''} />
      </button>
      {open && children}
    </section>
  );
}

/** Where "Chỉ đường" goes: the place, else a Google Maps link (even a short one). */
function directionsHref(a: Activity): string | null {
  if (a.place) return directionsUrl(a.place);
  const link = safeHttpUrl(a.link);
  return link && (isGoogleMapsUrl(link) || isShortMapsUrl(link)) ? link : null;
}

const KIND_LABEL: Record<NextKind, string> = {
  now: 'Đang diễn ra',
  next: 'Tiếp theo',
  anytime: 'Trong ngày',
  late: 'Chưa đánh dấu',
};

/**
 * The "Tiếp theo" card (spec §5.1): big time + countdown, title, place, and the three
 * thumb-zone actions at the bottom of the card (each ≥ 44 px tall).
 */
function NextCard({
  activity: a,
  kind,
  minutesUntil,
  late,
  onStatus,
  onLogExpense,
}: {
  activity: Activity;
  kind: NextKind;
  minutesUntil?: number;
  late: number;
  onStatus: (s: Activity['status']) => void;
  onLogExpense: () => void;
}) {
  const href = directionsHref(a);
  return (
    <section
      aria-label="Hoạt động tiếp theo"
      className="rounded-card border-2 border-brand-200 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
          {KIND_LABEL[kind]}
        </span>
        <CategoryChip category={a.category} />
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-bold tabular-nums">
          {a.startTime ? formatTimeRange(a.startTime, a.endTime) : 'Trong ngày'}
        </span>
        {kind === 'next' && minutesUntil !== undefined && (
          <span className="text-sm text-slate-500">({formatCountdown(minutesUntil)})</span>
        )}
      </div>
      {late > 0 && <p className="text-sm font-medium text-amber-700">{formatLate(late)}</p>}
      <p className="mt-1 text-xl font-semibold break-words">{a.title}</p>
      {(a.place || a.link) && (
        <p className="mt-1 flex items-center gap-1 truncate text-sm text-slate-500">
          <MapPin size={14} className="shrink-0" />
          <span className="truncate">{a.place?.name ?? 'Có link Google Maps'}</span>
        </p>
      )}
      {a.note && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{a.note}</p>}

      {/* F8/F18 (UI-5): ONE order everywhere — Chỉ đường → Đã đi → Bỏ qua — and exactly ONE
          primary: "Đã đi", the in-app core action used all day long. "Chỉ đường" only opens
          an external map (it leaves the app), so it steps down to a brand outline; "Bỏ qua"
          stays the quietest. whitespace-nowrap + compact padding: no label may wrap to two
          lines at 360 px. */}
      <div className="mt-4 flex gap-2">
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-btn border border-brand-700 px-2.5 text-sm font-semibold whitespace-nowrap text-brand-700 active:bg-brand-50"
          >
            <Navigation size={16} /> Chỉ đường
          </a>
        ) : (
          <span className="flex min-h-12 items-center px-1 text-xs text-slate-400 italic">
            Chưa có địa điểm
          </span>
        )}
        <button
          type="button"
          onClick={() => onStatus('done')}
          className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-btn bg-sage-600 font-semibold whitespace-nowrap text-white active:bg-sage-700"
        >
          <Check size={16} /> Đã đi
        </button>
        <button
          type="button"
          onClick={() => onStatus('skipped')}
          className="flex min-h-12 items-center justify-center gap-1 rounded-btn border border-field px-2.5 text-sm whitespace-nowrap text-slate-600 active:bg-slate-100"
        >
          <SkipForward size={16} /> Bỏ qua
        </button>
      </div>
      <button
        type="button"
        onClick={onLogExpense}
        className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-btn border border-accent-300 text-sm font-medium text-accent-800 active:bg-accent-50"
      >
        <Wallet size={15} /> Ghi chi phí cho “{a.title}”
      </button>
    </section>
  );
}

/** One quiet line when the day's plan is through (spec §5.1 — no confetti). */
function DayDone({
  trip,
  date,
  dayNumber,
  spent,
}: {
  trip: Trip;
  date: string;
  dayNumber: number;
  spent: number;
}) {
  const tomorrow = firstOfNextDay(trip.days, date);
  const a = tomorrow?.activity;
  return (
    <p
      role="status"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-card border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
    >
      <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
      <b>Xong ngày {dayNumber}</b>
      <span>
        {!tomorrow
          ? '— đây là ngày cuối của kế hoạch.'
          : a
            ? `— ngày mai bắt đầu ${a.startTime ? `${a.startTime} ` : ''}${a.title}.`
            : '— ngày mai chưa có hoạt động.'}
      </span>
      <span className="tabular-nums">Đã chi hôm nay {formatVnd(spent)}</span>
    </p>
  );
}

function TodayCard({
  activity: a,
  trip,
  isCurrent,
  late,
  currentDayId,
  todayDate,
  onStatus,
  onMoveDay,
  onJournal,
  onLogExpense,
}: {
  activity: Activity;
  trip: Trip;
  isCurrent: boolean;
  late: number;
  currentDayId: string;
  todayDate: string;
  onStatus: (s: Activity['status']) => void;
  onMoveDay: (dayId: string) => void;
  onJournal: (j: string) => void;
  onLogExpense: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const [journalOpen, setJournalOpen] = useState(false);
  const done = a.status === 'done';
  const skipped = a.status === 'skipped';

  return (
    <section
      className={`rounded-card border bg-white p-3.5 ${
        isCurrent ? 'border-emerald-400 ring-2 ring-emerald-200' : ''
      } ${done ? 'opacity-75' : ''} ${skipped ? 'border-dashed opacity-70' : ''}`}
    >
      <div className="flex items-start gap-3">
        {/* F23 (UI-5): the time chip is ALWAYS neutral — the category colour here carried
            no legend and read as a status. The time itself is the information. */}
        <span className="mt-0.5 rounded-chip bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
          {formatTimeRange(a.startTime, a.endTime) || 'Trong ngày'}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`font-medium ${done ? 'line-through' : ''} ${skipped ? 'text-slate-500' : ''}`}
          >
            {isCurrent && <Clock size={13} className="mr-1 inline text-emerald-600" />}
            {a.title}
          </p>
          {a.place && <p className="truncate text-xs text-slate-500">{a.place.name}</p>}
          {late > 0 && (
            <p className="mt-0.5 text-xs font-medium text-amber-600">{formatLate(late)}</p>
          )}
          {skipped && <p className="mt-0.5 text-xs text-slate-500">Đã bỏ qua</p>}
        </div>
        {done ? (
          <CheckCircle2 size={20} className="shrink-0 text-emerald-600" />
        ) : (
          <Circle size={20} className="shrink-0 text-slate-300" />
        )}
      </div>

      {/* One-thumb action row: big touch targets, the most-used action first. */}
      <div className="mt-3 flex gap-2">
        {directionsHref(a) && (
          <a
            href={directionsHref(a)!}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-btn border border-brand-700 px-2.5 text-sm font-medium whitespace-nowrap text-brand-700 active:bg-brand-50"
          >
            <Navigation size={15} /> Chỉ đường
          </a>
        )}
        {!done && !skipped && (
          <button
            onClick={() => onStatus('done')}
            className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-btn bg-sage-600 text-sm font-medium whitespace-nowrap text-white active:bg-sage-700"
          >
            <Check size={15} /> Đã đi
          </button>
        )}
        {!done && !skipped && (
          <button
            onClick={() => onStatus('skipped')}
            className="flex min-h-11 items-center justify-center gap-1 rounded-btn border border-field px-2.5 text-sm whitespace-nowrap text-slate-600 active:bg-slate-100"
          >
            <SkipForward size={15} /> Bỏ qua
          </button>
        )}
      </div>

      <div className="mt-1 flex flex-wrap gap-x-4 text-xs [&>button]:min-h-11">
        <button onClick={onLogExpense} className="font-medium text-brand-700 active:text-brand-800">
          + Ghi chi phí
        </button>
        <button
          onClick={() => setJournalOpen((v) => !v)}
          className="font-medium text-slate-500 active:text-slate-700"
        >
          {journalOpen ? 'Đóng nhật ký' : a.journal ? 'Nhật ký ✎' : '+ Nhật ký'}
        </button>
        {skipped && (
          <button
            onClick={() => setMoving((v) => !v)}
            className="font-medium text-amber-600 active:text-amber-800"
          >
            Dời sang ngày khác
          </button>
        )}
        {(done || skipped) && (
          <button
            onClick={() => onStatus('planned')}
            className="text-slate-500 active:text-slate-600"
          >
            Hoàn tác
          </button>
        )}
      </div>

      {moving && (
        <div className="mt-2 flex items-center gap-2">
          <select
            aria-label="Chọn ngày đích"
            className="min-h-11 flex-1 rounded-btn border border-field px-3 text-sm"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onMoveDay(e.target.value);
                setMoving(false);
              }
            }}
          >
            <option value="" disabled>
              Chọn ngày…
            </option>
            {/* Not the same day, not the past (review phase-3 1.3); numbered by the day's
                real place in the trip (#19). */}
            {moveTargets(trip.days, currentDayId, todayDate).map((d) => (
              <option key={d.id} value={d.id}>
                Ngày {d.number} · {formatDayMonth(d.date)} {weekdayVi(d.date)}
              </option>
            ))}
          </select>
        </div>
      )}

      {journalOpen && <JournalEditor initial={a.journal ?? ''} onSave={onJournal} />}
    </section>
  );
}

/* ---------------------------------- after ----------------------------------- */

function After({ trip, onOpenExpenses }: { trip: Trip; onOpenExpenses: () => void }) {
  const all = trip.days.flatMap((d) => d.activities);
  const sum = activitySummary(all);
  const spent = sumExpenses(trip.expenses);

  return (
    <div className="space-y-4">
      <section className="rounded-card bg-brand-800 p-5 text-white">
        <p className="text-sm opacity-90">{trip.name} đã kết thúc</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-2xl font-bold text-sage-300">{sum.done}</p>
            <p className="text-xs opacity-80">Đã đi</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-slate-300">{sum.skipped}</p>
            <p className="text-xs opacity-80">Bỏ qua</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-accent-300">{sum.planned}</p>
            <p className="text-xs opacity-80">Chưa đi</p>
          </div>
        </div>
      </section>

      <section className="rounded-card border bg-white p-4">
        <h2 className="flex items-center gap-2 font-medium">
          <Wallet size={17} className="text-brand-700" /> Chi tiêu
        </h2>
        <p className="mt-2 text-2xl font-bold">{formatVnd(spent)}</p>
        {trip.budget != null && trip.budget > 0 && (
          <p
            className={`mt-1 text-sm ${spent > trip.budget ? 'font-medium text-red-600' : 'text-slate-500'}`}
          >
            {spent > trip.budget ? 'Vượt' : 'Còn lại so với'} ngân sách {formatVnd(trip.budget)}:{' '}
            {formatVnd(Math.abs(trip.budget - spent))}
          </p>
        )}
        <button
          onClick={onOpenExpenses}
          className="mt-3 w-full rounded-btn bg-brand-400 py-2.5 text-sm font-medium text-brand-900 active:bg-brand-500"
        >
          Xem báo cáo chi tiêu
        </button>
      </section>
    </div>
  );
}

/**
 * Journal textarea with debounced autosave. On a phone the blur event often never fires
 * (user hits Home or locks the screen mid-typing) — so saving must not depend on blur
 * alone: debounce on change, flush on blur AND when the app goes to background
 * (review phase-3 1.5).
 */
function JournalEditor({ initial, onSave }: { initial: string; onSave: (j: string) => void }) {
  const [value, setValue] = useState(initial);
  // Refs so the flush effects stay stable — an effect depending on `value` tears down
  // and flushes on EVERY keystroke, defeating the debounce entirely (self-review).
  const valueRef = useRef(initial);
  const savedRef = useRef(initial);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    if (valueRef.current !== savedRef.current) {
      savedRef.current = valueRef.current;
      onSave(valueRef.current);
    }
  }, [onSave]);
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      flush();
    };
  }, [flush]);
  return (
    <textarea
      aria-label="Nhật ký hoạt động"
      value={value}
      maxLength={20000}
      onChange={(e) => {
        setValue(e.target.value);
        valueRef.current = e.target.value;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(flush, 800);
      }}
      onBlur={flush}
      placeholder="Ghi lại cảm nhận, tips, giá thực trả…"
      rows={3}
      className="mt-2 w-full rounded-btn border border-field bg-slate-50 px-3 py-2 text-sm outline-none focus:border-brand-400"
    />
  );
}
