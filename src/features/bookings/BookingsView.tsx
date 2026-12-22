import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  MapPin,
  Pencil,
  Plus,
  Ticket,
  TriangleAlert,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { btnPrimary, CARD_CLS } from '../../components/ui';
import { formatDayMonth, nowInVietnamLocal, weekdayVi } from '../../lib/dates';
import { bookingDays, isStayLike } from '../../lib/bookingSpread';
import { googleMapsUrl, opensOriginalSpot } from '../../lib/maps';
import { formatVnd } from '../../lib/money';
import { bookingOutsideTrip } from '../../lib/tripRange';
import {
  addBooking,
  deleteBooking,
  deleteExpense,
  restoreBooking,
  roomFor,
  updateBooking,
  updateExpense,
} from '../../store/tripOps';
import { isFixed } from '../../lib/expenseGroups';
import { expenseSource, findUnlinkedTwin, isUnlinkedTwin } from '../../lib/expenseDuplicate';
import { DuplicateExpenseDialog } from '../expenses/DuplicateExpenseDialog';
import { showToast, useToast } from '../../store/toast';
import { useTrips } from '../../store/trips';
import type { Booking, Expense, Trip } from '../../types/trip';
import { BookingForm } from './BookingForm';
import { BOOKING_TYPE_ICON } from './bookingIcons';
import {
  announceLinkedChange,
  bookingExpenseAction,
  linkedChange,
  type LinkedChange,
} from './bookingExpense';
import { BOOKING_TYPE_LABEL, knownType, splitBookings, timeOf } from './bookingTypes';

/** "Thứ 3 10/03" from a date or datetime-local string. */
const dayOf = (value: string): string => {
  const date = value.slice(0, 10);
  return `${weekdayVi(date)} ${formatDayMonth(date)}`;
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
      ta.setAttribute('readonly', '');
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

/**
 * Bookings tab (GĐ4, UI-3): "Sắp tới" / "Đã qua" by Vietnam time, each booking a ticket
 * stub — big departure → arrival times, the booking code large and one tap to copy (to
 * show staff at the counter). CRUD stays plain trip edits.
 */
export function BookingsView({
  trip,
  reveal = null,
  onOpenExpense,
  expenseEditor,
}: {
  trip: Trip;
  /** TripPage's pending "Xem" target — used only to open "Đã qua" when it hides it. */
  reveal?: { tab: string; id: string; auto?: boolean } | null;
  /** The "Đã ghi chi" chip: open the expense it stands for in the expenses tab. */
  onOpenExpense?: (expenseId: string) => void;
  /** The trip page's expense editor for the "Sửa" action of the "Ghi chi" toast — undefined
   *  once that page is gone (see bookingExpenseAction). */
  expenseEditor?: () => ((expenseId: string) => void) | undefined;
}) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [form, setForm] = useState<{ edit?: Booking } | null>(null);
  // Issue #108 R4: "Ghi chi" next to a hand-logged entry of the same amount and category.
  const [twinOf, setTwinOf] = useState<{ booking: Booking; expense: Expense } | null>(null);
  // The add toast's "Xem" may be tapped after this view is gone (its action is `keep`).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { upcoming, past } = splitBookings(trip.bookings, nowInVietnamLocal());
  // Nothing ahead any more (after the trip): show the history open.
  const [pastOpen, setPastOpen] = useState(upcoming.length === 0);
  // "Xem" on a booking that landed in the collapsed "Đã qua" section would scroll to
  // nothing — open it once for that reveal (like the expense filters give way, review
  // UI-6 round 5). Auto reveals leave it alone; collapsing it again afterwards sticks.
  const handledReveal = useRef<typeof reveal>(null);
  const revealInPast = Boolean(
    reveal &&
    reveal.tab === 'bookings' &&
    !reveal.auto &&
    !pastOpen &&
    past.some((b) => b.id === reveal.id),
  );
  useEffect(() => {
    if (!revealInPast || handledReveal.current === reveal) return;
    // Deferred (react-hooks/set-state-in-effect); TripPage's reveal poll keeps retrying.
    const t = setTimeout(() => {
      handledReveal.current = reveal;
      setPastOpen(true);
    }, 0);
    return () => clearTimeout(t);
  }, [reveal, revealInPast]);

  const totalCost = trip.bookings.reduce((s, b) => s + (b.cost ?? 0), 0);
  const full = roomFor.bookings(trip) === 0;
  /**
   * Card "Xóa": delete now, undo from the toast (spec §1.2 rule 5 — undo beats asking,
   * same pattern as expenses and activities). Focus moves to the neighbour card's
   * delete button so it does not fall to <body> with the removed one.
   */
  const undoBatch = useRef<{
    undo: () => void;
    items: { b: Booking; expenses: Expense[] }[];
  } | null>(null);
  const removeBooking = (b: Booking) => {
    if (!trip.bookings.some((x) => x.id === b.id)) return;
    // Only cards actually on screen: a collapsed "Đã qua" renders none (review PR #55).
    const shown = [...upcoming, ...(pastOpen ? past : [])].map((x) => x.id);
    const neighbour: string | undefined =
      shown[shown.indexOf(b.id) + 1] ?? shown[shown.indexOf(b.id) - 1];
    // The expenses logged from it stay, unlinked (decision #6 C) — read from the store at
    // delete time so the undo relinks exactly those.
    let expenses: Expense[] = [];
    updateTrip(trip.id, (t) => {
      expenses = t.expenses.filter((e) => e.bookingId === b.id);
      return deleteBooking(t, b.id);
    });
    setTimeout(() => {
      const btn =
        (neighbour
          ? document
              .querySelector(`[data-reveal-id="${neighbour}"]`)
              ?.querySelector<HTMLElement>('button[aria-label^="Xóa"]')
          : null) ?? document.querySelector<HTMLElement>('[data-add-booking]');
      btn?.focus();
    });
    // One undo for deletes made while the previous delete's toast is up (see ExpensesView).
    const prev = undoBatch.current;
    const item = { b, expenses };
    const items =
      prev && useToast.getState().toast?.undo === prev.undo ? [...prev.items, item] : [item];
    const undo = () => {
      let lost = 0;
      let lostPaid = 0;
      updateTrip(trip.id, (t) => {
        let next = t;
        for (const it of items) {
          const r = restoreBooking(next, it.b, it.expenses);
          if (!r.bookings.some((x) => x.id === it.b.id)) {
            // Booking cap full: its expenses stay out too.
            lost += 1;
            lostPaid += it.expenses.reduce((s, e) => s + e.amount, 0);
          } else {
            // Back in (or already back via sync) — but the expense list may have filled up
            // meanwhile: say which money did not come back (review PR #64).
            for (const e of it.expenses)
              if (!r.expenses.some((x) => x.id === e.id)) lostPaid += e.amount;
          }
          next = r;
        }
        return next;
      });
      if (lost)
        showToast(
          lostPaid
            ? `Không hoàn tác được — đã đủ số đặt chỗ tối đa (khoản chi ${formatVnd(lostPaid)} cũng chưa khôi phục)`
            : 'Không hoàn tác được — đã đủ số đặt chỗ tối đa',
        );
      else if (lostPaid)
        showToast(
          `Không khôi phục được khoản chi ${formatVnd(lostPaid)} — đã đủ số khoản chi tối đa`,
        );
    };
    undoBatch.current = { undo, items };
    // Every expense the batch unlinked, not just this delete's (review PR #64).
    const kept = items.flatMap((it) => it.expenses);
    const paid = kept.reduce((s, e) => s + e.amount, 0);
    const what = items.length > 1 ? `${items.length} đặt chỗ` : `“${b.title}”`;
    if (!kept.length) {
      showToast(`Đã xóa ${what}`, undo);
      return;
    }
    const ids = new Set(kept.map((e) => e.id));
    showToast(
      `Đã xóa ${what}. ${kept.length > 1 ? `${kept.length} khoản chi` : 'Khoản chi'} ${formatVnd(paid)} vẫn giữ`,
      undo,
      {
        label: 'Xóa luôn',
        // Touches only the store: still valid after leaving the trip page.
        keep: true,
        // Only entries still unlinked — one relinked or re-logged meanwhile is not touched.
        // Money gone must stay reversible like every delete (review PR #70): a new toast
        // says what left, and its "Hoàn tác" is the same one — restoreBooking brings the
        // booking AND the deleted entries back.
        onClick: () => {
          const out = { gone: 0 };
          updateTrip(trip.id, (t) => {
            const gone = t.expenses.filter((e) => ids.has(e.id) && !e.bookingId);
            out.gone = gone.reduce((s, e) => s + e.amount, 0);
            return gone.reduce((next, e) => deleteExpense(next, e.id), t);
          });
          if (out.gone) showToast(`Đã xóa ${what} và khoản chi ${formatVnd(out.gone)}`, undo);
        },
      },
    );
  };

  const logBookingCost = (b: Booking, allowTwin = false) =>
    b.cost &&
    bookingExpenseAction(
      (fn) => updateTrip(trip.id, fn),
      b.id,
      b.cost,
      b.title,
      expenseEditor,
      allowTwin,
    ).onClick();

  /** R4 "Không – gắn khoản đó vào đặt chỗ": the hand-logged entry becomes this booking's
   *  (the card turns "Đã ghi chi"); no new money. Its fixed / daily standing is kept as the
   *  user left it — the link alone would make it count as fixed (isFixed). Checked again
   *  on the trip as it is NOW (review PR #115): another tab or device may have logged the
   *  booking, deleted it or used the entry while the dialog was open — one booking never
   *  gets two expenses, and the toast says what really happened. */
  const linkTwin = (b: Booking, e: Expense) => {
    const out: { result: 'ok' | 'gone' | 'linked' | 'used'; was?: Expense } = { result: 'gone' };
    updateTrip(trip.id, (t) => {
      const booking = t.bookings.find((x) => x.id === b.id);
      if (!booking?.cost) return t; // deleted, or its price removed
      if (t.expenses.some((x) => x.bookingId === b.id)) {
        out.result = 'linked';
        return t;
      }
      // Still the entry the dialog showed: same price and category as the booking now, and
      // tied to nothing (review PR #115) — an edit meanwhile must not link the wrong money.
      const cur = t.expenses.find((x) => x.id === e.id);
      if (!cur || !isUnlinkedTwin(cur, booking)) {
        out.result = 'used';
        return t;
      }
      out.result = 'ok';
      out.was = cur;
      return updateExpense(t, cur.id, { bookingId: b.id, fixed: isFixed(cur) });
    });
    const was = out.was;
    if (out.result === 'ok' && was)
      showToast(`Đã gắn khoản ${formatVnd(was.amount)} vào “${b.title}”`, () =>
        updateTrip(trip.id, (t) =>
          // Only while it is still this booking's: never undo a later change.
          t.expenses.some((x) => x.id === was.id && x.bookingId === b.id)
            ? updateExpense(t, was.id, { bookingId: undefined, fixed: was.fixed })
            : t,
        ),
      );
    else if (out.result === 'linked') showToast('Khoản chi của đặt chỗ này đã được ghi rồi');
    else if (out.result === 'used')
      showToast('Không gắn được — khoản đó vừa bị sửa, xóa hoặc đã được gắn chỗ khác');
    else showToast('Không gắn được — đặt chỗ này đã bị xóa hoặc không còn giá');
  };

  const card = (b: Booking) => (
    <TicketCard
      key={b.id}
      b={b}
      outside={bookingOutsideTrip(trip, b)}
      expenseId={trip.expenses.find((e) => e.bookingId === b.id)?.id}
      onLogExpense={() => {
        if (!b.cost) return;
        const twin = findUnlinkedTwin(trip, b);
        if (twin) setTwinOf({ booking: b, expense: twin });
        else logBookingCost(b);
      }}
      onOpenExpense={onOpenExpense}
      onEdit={() => setForm({ edit: b })}
      onDelete={removeBooking}
    />
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-500">
          {trip.bookings.length} đặt chỗ
          {totalCost > 0 && <span className="tabular-nums"> · {formatVnd(totalCost)}</span>}
        </p>
        <button
          type="button"
          data-add-booking=""
          onClick={() => setForm({})}
          disabled={full}
          title={full ? 'Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới' : undefined}
          className={btnPrimary}
        >
          <Plus size={16} />
          Thêm đặt chỗ
        </button>
      </div>

      {trip.bookings.length === 0 && (
        <EmptyState
          icon={Ticket}
          title="Chưa có đặt chỗ nào"
          hint="Lưu vé xe/tàu/máy bay, khách sạn, thuê xe ở đây để thấy đúng ngày ở Lịch trình và Hôm nay."
        />
      )}

      {upcoming.length > 0 && (
        <section aria-labelledby="bk-upcoming" className="space-y-2">
          <h2 id="bk-upcoming" className="text-sm font-semibold text-slate-700">
            Sắp tới ({upcoming.length})
          </h2>
          {upcoming.map(card)}
        </section>
      )}

      {past.length > 0 && (
        <section aria-label="Đã qua" className="space-y-2">
          <button
            type="button"
            onClick={() => setPastOpen((v) => !v)}
            aria-expanded={pastOpen}
            className="flex min-h-11 w-full items-center justify-between rounded-btn px-1 text-sm font-semibold text-slate-500 outline-none focus-visible:ring-2 focus-visible:ring-brand-700"
          >
            Đã qua ({past.length})
            <ChevronDown size={18} className={pastOpen ? 'rotate-180' : ''} />
          </button>
          {pastOpen && <div className="space-y-2 opacity-80">{past.map(card)}</div>}
        </section>
      )}

      {twinOf && (
        <DuplicateExpenseDialog
          lead={
            twinOf.expense.source === 'import'
              ? 'Đã có khoản nhập từ file trùng số tiền và nhóm:'
              : 'Đã có khoản chưa gắn đặt chỗ nào, trùng số tiền và nhóm:'
          }
          amount={twinOf.expense.amount}
          date={twinOf.expense.date}
          category={twinOf.expense.category}
          source={expenseSource(trip, twinOf.expense)}
          onLink={() => linkTwin(twinOf.booking, twinOf.expense)}
          onContinue={() => logBookingCost(twinOf.booking, true)}
          onClose={() => setTwinOf(null)}
        />
      )}
      {form && (
        <BookingForm
          trip={trip}
          initial={form.edit}
          onClose={() => setForm(null)}
          onSave={(input) => {
            const editId = form.edit?.id;
            let addedId: string | undefined;
            let change: LinkedChange | null = null;
            let gone = false;
            updateTrip(trip.id, (t) => {
              if (editId) {
                // Deleted elsewhere (sync, another tab) while the form was open: do not bump
                // the trip for nothing — say why the edit went nowhere (same as TripPage).
                if (!t.bookings.some((b) => b.id === editId)) {
                  gone = true;
                  return t;
                }
                const next = updateBooking(t, editId, input);
                change = linkedChange(t, next, editId);
                return next;
              }
              // Diff against the store's current list, not the last render's (same race
              // as the speed-dial path in TripPage).
              const before = new Set(t.bookings.map((b) => b.id));
              const next = addBooking(t, input);
              if (next !== t) addedId = next.bookings.find((b) => !before.has(b.id))?.id;
              return next;
            });
            // An expense logged from it followed the edit — say so, with undo.
            if (gone) showToast('Không lưu được — đặt chỗ này đã bị xóa');
            else if (editId) announceLinkedChange((fn) => updateTrip(trip.id, fn), change);
            // One-tap expense logging (owner decision — see bookingExpense.ts): only on
            // ADD, only when a price was typed. Edit never re-offers: the money reality
            // of an existing booking is the user's own to track.
            if (!editId && !addedId) {
              // The cap filled up (sync pull) while the form was open — say so instead of
              // closing silently, like the speed-dial path (review PR #55).
              showToast('Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới');
              return;
            }
            if (!editId && addedId) {
              // Every add confirms with "Hoàn tác", like the speed-dial path; "Ghi chi …"
              // rides along only when a price was typed (review PR #55).
              const id = addedId;
              const undoAdd = () => updateTrip(trip.id, (t) => deleteBooking(t, id));
              showToast(
                `Đã thêm đặt chỗ “${input.title}”`,
                undoAdd,
                input.cost
                  ? bookingExpenseAction(
                      (fn) => updateTrip(trip.id, fn),
                      id,
                      input.cost,
                      input.title,
                      expenseEditor,
                      false,
                      // A twin stops "Ghi chi": keep this add's undo, "Xem" opens the card's
                      // "Khoản ghi trùng?" right here (review PR #115).
                      {
                        undo: undoAdd,
                        view: () =>
                          mounted.current
                            ? (twin) => {
                                const b = useTrips
                                  .getState()
                                  .trips.find((t) => t.id === trip.id)
                                  ?.bookings.find((x) => x.id === id);
                                if (b) setTwinOf({ booking: b, expense: twin });
                              }
                            : undefined,
                      },
                    )
                  : undefined,
              );
            }
          }}
        />
      )}
    </div>
  );
}

function TicketCard({
  b,
  outside,
  expenseId,
  onLogExpense,
  onOpenExpense,
  onEdit,
  onDelete,
}: {
  b: Booking;
  /** Issue #61: a date falls outside the trip range — say so on the card. */
  outside: boolean;
  /** The expense logged from this booking's price, if any. */
  expenseId?: string;
  onLogExpense: () => void;
  onOpenExpense?: (expenseId: string) => void;
  onEdit: () => void;
  onDelete: (b: Booking) => void;
}) {
  const Icon = BOOKING_TYPE_ICON[knownType(b.type)];
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const copy = async () => {
    if (!b.code) return;
    const ok = await copyText(b.code);
    setCopied(ok ? 'ok' : 'fail');
    if (ok) setTimeout(() => setCopied((c) => (c === 'ok' ? null : c)), 2000);
  };
  const startTime = timeOf(b.start);
  const endTime = b.end ? timeOf(b.end) : '';
  // Same count as the expense's spread and the form's cap note (decision #7).
  const span = bookingDays(b);

  return (
    <article aria-label={b.title} data-reveal-id={b.id} className={`overflow-hidden ${CARD_CLS}`}>
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 rounded-chip bg-brand-50 p-1.5 text-brand-700">
              <Icon size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                {BOOKING_TYPE_LABEL[knownType(b.type)]}
                {outside && (
                  <Chip tone="amber">
                    <TriangleAlert size={12} aria-hidden="true" />
                    Ngoài kế hoạch
                  </Chip>
                )}
              </p>
              <p className="leading-tight font-medium break-words">{b.title}</p>
            </div>
          </div>
          <div className="-mt-1 -mr-1 flex shrink-0">
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Sửa ${b.title}`}
              className="flex h-11 w-11 items-center justify-center rounded-chip text-slate-500 hover:bg-slate-100"
            >
              <Pencil size={16} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(b)}
              aria-label={`Xóa ${b.title}`}
              className="flex h-11 w-11 items-center justify-center rounded-chip text-slate-500 hover:bg-red-50 hover:text-red-500"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {isStayLike(b.type) ? (
          // A stay and a rental read alike (mockup booking-rental-split §1): nights for a
          // stay, days of use (pick-up and return day both count) for a rental.
          <div className="mt-2">
            <p className="text-sm text-slate-700" data-testid="stay-times">
              {b.type === 'rental' ? 'Nhận xe' : 'Nhận phòng'}{' '}
              <b className="tabular-nums">{startTime || '—'}</b>
              {b.end && (
                <>
                  {' '}
                  · Trả <b className="tabular-nums">{endTime || '—'}</b>
                </>
              )}
            </p>
            <p className="text-xs text-slate-500">
              {dayOf(b.start)}
              {b.end && ` → ${dayOf(b.end)}`}
              {span > 0 && ` · ${span} ${b.type === 'rental' ? 'ngày' : 'đêm'}`}
            </p>
          </div>
        ) : (
          <div className="mt-2 flex items-end gap-3">
            <div>
              <p className="text-2xl leading-none font-bold tabular-nums">{startTime || '—'}</p>
              <p className="mt-1 text-xs text-slate-500">{dayOf(b.start)}</p>
            </div>
            {b.end && (
              <>
                <ArrowRight size={18} className="mb-5 text-slate-500" aria-label="đến" />
                <div>
                  <p className="text-2xl leading-none font-bold tabular-nums text-slate-600">
                    {endTime || '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {b.end.slice(0, 10) === b.start.slice(0, 10) ? 'cùng ngày' : dayOf(b.end)}
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        {(b.place || (b.cost != null && b.cost > 0)) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {b.place && (
              <a
                href={googleMapsUrl(b.place)}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-9 items-center gap-1 rounded-chip bg-brand-50 px-2.5 text-xs font-medium text-brand-700"
              >
                <MapPin size={13} />
                <span className="max-w-48 truncate">{b.place.name}</span>
                {opensOriginalSpot(b.place) && (
                  <span className="shrink-0 font-normal">(vị trí gốc)</span>
                )}
              </a>
            )}
            {b.cost != null && b.cost > 0 && (
              <>
                <span className="text-xs text-slate-500 tabular-nums">{formatVnd(b.cost)}</span>
                {expenseId ? (
                  <span className="flex min-h-11 items-center">
                    <button
                      type="button"
                      onClick={() => onOpenExpense?.(expenseId)}
                      className="flex items-center gap-1 rounded-chip bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
                    >
                      <Check size={13} aria-hidden="true" />
                      Đã ghi chi
                    </button>
                  </span>
                ) : (
                  <>
                    <span className="rounded-chip bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      Chưa ghi chi
                    </span>
                    <span className="flex min-h-11 items-center">
                      <button
                        type="button"
                        onClick={onLogExpense}
                        className="flex items-center gap-1 rounded-chip border border-brand-200 bg-white px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
                      >
                        <Plus size={13} aria-hidden="true" />
                        Ghi chi
                      </button>
                    </span>
                  </>
                )}
              </>
            )}
          </div>
        )}
        {b.note && <p className="mt-1.5 text-xs break-words text-slate-500">{b.note}</p>}
      </div>

      {b.code && (
        // The stub: dashed tear line, code big enough to read out or show at a counter.
        <div className="flex items-center justify-between gap-3 border-t border-dashed border-slate-300 bg-slate-50 px-3 py-2">
          <div className="min-w-0">
            <p className="text-caption text-slate-500">Mã đặt chỗ</p>
            <p className="font-mono text-xl font-bold tracking-wider break-all text-slate-800 select-all">
              {b.code}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void copy()}
            aria-label={`Chép mã ${b.code}`}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-btn px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-700 ${
              copied === 'ok'
                ? 'bg-emerald-600 text-white'
                : 'border border-field bg-white text-slate-700 active:bg-slate-100'
            }`}
          >
            {copied === 'ok' ? <Check size={16} /> : <Copy size={16} />}
            {copied === 'ok' ? 'Đã chép' : 'Chép'}
          </button>
        </div>
      )}
      {/* Live region exists before the copy so screen readers announce the change
          (a region inserted together with its text is often not read). */}
      {b.code && (
        <p
          role="status"
          className={`px-3 text-xs ${copied === 'fail' ? 'pb-2 font-medium text-red-600' : 'sr-only'}`}
        >
          {copied === 'ok'
            ? `Đã chép mã ${b.code}`
            : copied === 'fail'
              ? 'Không chép được — bấm giữ vào mã để chọn và sao chép.'
              : ''}
        </p>
      )}
    </article>
  );
}
