import {
  ArrowLeft,
  Backpack,
  CalendarPlus,
  CalendarCheck,
  CalendarX,
  Check,
  FileUp,
  List,
  Map as MapIcon,
  Plus,
  Ticket,
  Wallet,
} from 'lucide-react';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { SectionBoundary } from '../../components/SectionBoundary';
import { Z } from '../../lib/z';
import { LG_QUERY, useMediaQuery } from '../../lib/useMediaQuery';
import { syncNow, useSync } from '../../store/sync';
import { NotFound } from '../../components/NotFound';
import { formatDateRange, todayInVietnam } from '../../lib/dates';
import { linkClick, navigate } from '../../lib/router';
import {
  announceLinkedChange,
  bookingExpenseAction,
  linkedChange,
  type LinkedChange,
} from '../bookings/bookingExpense';
import {
  addActivity,
  addBooking,
  addChecklistItem,
  deleteActivity,
  deleteBooking,
  removeChecklistItems,
  roomFor,
  findActivity,
  moveActivity,
  restoreActivity,
  setDayTitle,
  sortDayByTime,
  updateActivity,
  updateBooking,
  type ActivityInput,
} from '../../store/tripOps';
import { showToast, useToast } from '../../store/toast';
import { useTrip, useTrips } from '../../store/trips';
import type { Activity, Trip } from '../../types/trip';
import { ActivityDialog } from './ActivityDialog';
import { ActivityTable } from './ActivityTable';
import { STATUS_LABEL } from './categories';
import { dayBgCls, dayOutlineCls } from './dayColors';
import { DayHeader, type ListView } from './DayHeader';
import { Segment, Segmented } from '../../components/Segmented';
import { DayTabs } from './DayTabs';
import { isDayDropId, resolveDrop } from './dnd';
import { SortableActivityCard } from './SortableActivityCard';
import { AccountMenu } from '../../components/AccountMenu';
import { OfflineBar, SyncStatus } from '../../components/SyncStatus';
import { SpeedDial } from '../../components/SpeedDial';
import { BookingForm } from '../bookings/BookingForm';
import { bookingEventsOn, bookingSelectId, mergeTimeline } from '../bookings/bookingTimeline';
import { BookingTimelineRow } from './BookingTimelineRow';
import { OutsidePlanSection } from './OutsidePlanSection';
import { ChecklistItemDialog } from '../checklist/ChecklistItemDialog';
import { btnPrimary, btnSecondary } from '../../components/ui';
import { EmptyState } from '../../components/EmptyState';
import { StartSkeleton } from '../../components/StartSkeleton';
import { safeHttpUrl } from '../../lib/url';
import { downloadFile } from '../../lib/download';
import { TripHeaderActions } from './TripHeaderActions';
import { getTripPhase } from '../../lib/tripPhase';
import { TodayView } from '../today/TodayView';
import { BookingsView } from '../bookings/BookingsView';
import { ChecklistView } from '../checklist/ChecklistView';
import { ExpenseForm, type ExpensePrefill } from '../expenses/ExpenseForm';
import { ExpensesView } from '../expenses/ExpensesView';
import type { Expense } from '../../types/trip';
import { activityToExpenseCategory } from '../../lib/expenseStats';

type Screen = 'today' | 'plan' | 'bookings' | 'expenses' | 'checklist';

export function TripPage({ id }: { id: string }) {
  const trip = useTrip(id);
  // Ongoing trips open straight on the Today screen — that is the one the traveller
  // needs ten times a day; everyone else wants the planner.
  const [screen, setScreen] = useState<Screen>(() =>
    getTripPhase({ startDate: trip?.startDate ?? '', endDate: trip?.endDate ?? '' }).phase ===
    'during'
      ? 'today'
      : 'plan',
  );
  const [expenseForm, setExpenseForm] = useState<ExpensePrefill | null>(null);
  // "Sửa" on a "Ghi chi" toast (#79) runs after the expense was added: read it from the
  // store, not from the `trip` of the render that made the toast — that one predates it.
  const editExpense = (expenseId: string) => {
    const e = useTrips
      .getState()
      .trips.find((t) => t.id === id)
      ?.expenses.find((x) => x.id === expenseId);
    // Only the toast's "Sửa" calls this, and that toast goes away: anchor focus on the
    // current tab FIRST — also when the entry is gone, and on iOS Safari where a tapped
    // button never takes focus — so it never falls to <body> (review PR #82).
    navRef.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.focus({ preventScroll: true });
    // Deleted meanwhile (sync, another tab): say so instead of a tap that opens nothing.
    if (!e) {
      showToast('Không mở được — khoản chi này đã bị xóa');
      return;
    }
    setExpenseForm({ edit: e });
  };
  // The "Ghi chi" action outlives this page (keep: true), and the toast it then makes must
  // not offer a "Sửa" bound to an unmounted page (review PR #82).
  const navRef = useRef<HTMLElement>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const expenseEditor = () => (live.current ? editExpense : undefined);
  // Speed-dial quick-adds open their form IN PLACE over whichever tab is showing (owner
  // decision — flow B of mockup/speeddial-inplace.html): the tab never jumps first, and
  // Hủy never navigates. After a successful save the user stays put and a toast confirms
  // with "Hoàn tác" — plus "Xem" to jump to the item's tab BY CHOICE when the add happened
  // away from it.
  // The day the "+ Hoạt động" dialog opens on (null = closed).
  const [activityAdd, setActivityAdd] = useState<string | null>(null);
  // The day Lịch trình is showing — the dial adds there when used on that tab, like the
  // old plan FAB did ("ngày đang xem"; review UI-6 round 6). Read only in the dial's
  // handler, so a ref (no re-render per day switch).
  const planDayRef = useRef<string | null>(null);
  const onPlanDayShown = useCallback((dayId: string) => {
    planDayRef.current = dayId;
  }, []);
  const [bookingAdd, setBookingAdd] = useState(false);
  // Booking rows on Lịch trình / Hôm nay / the map open the booking's edit form right
  // where the user is (mockup booking-timeline.html) — no jump to the Đặt chỗ tab.
  const [bookingEdit, setBookingEdit] = useState<string | null>(null);
  const [itemAdd, setItemAdd] = useState(false);
  // The toast's "Xem" always means the same thing — show me the item I just added —
  // whether or not its tab is already open (owner decision, review round 4): switch tab
  // if needed, then scroll the exact row/card into view and flash it once. Being on the
  // right tab never guarantees the item is visible (multi-day itinerary, long lists).
  const [reveal, setReveal] = useState<{ tab: string; id: string; auto?: boolean } | null>(null);
  const updateTrip = useTrips((s) => s.updateTrip);
  // Sync conflicts demand a decision at the bottom of the screen — the FAB must not sit
  // on top of them or "Dùng bản server" becomes untappable on phones (review phase-3 1.2).
  const hasConflicts = useSync((st) => Object.keys(st.conflicts).length > 0);
  // Review PR #70: only a FINISHED first pull says a missing trip is really gone. Before it
  // (sync not started yet, a follower tab not told yet, the pull in flight) the trip may
  // still come; a failed pull or no network says so instead of claiming it was deleted.
  // A trip the pull listed but could not fetch is not gone either (review PR #70).
  const unfetched = useSync((st) => st.unfetched.includes(id));
  const pulled = useSync((st) => st.pulled) && !unfetched;
  const mustUpdate = useSync((st) => st.mustUpdate);
  const cannotPull = useSync((st) => !st.online || st.lastError || st.pullFailed) || unfetched;

  // "Xem" drives THIS page's tab/reveal state; the toast lives in App and can outlast the
  // page (back to the trips list within 5 s), where Xem would silently do nothing. Drop the
  // action when the page goes away — "Hoàn tác" stays, it only touches the store (review
  // UI-6 round 5). Every toast action in the app comes from this page.
  useEffect(
    () => () => {
      const t = useToast.getState().toast;
      // Store-only actions (keep: "Ghi chi …") still work anywhere — keep them (review PR #55).
      if (t?.action && !t.action.keep) useToast.setState({ toast: { ...t, action: undefined } });
    },
    [id],
  );

  // Reveal mechanics: the target tab may still be mounting (and the itinerary may need
  // one more render to switch days), so poll briefly for the row. Activity cards/rows
  // predate this feature and use id attributes; everything else carries data-reveal-id.
  useEffect(() => {
    if (!reveal) return;
    const selector = `[data-reveal-id="${CSS.escape(reveal.id)}"], #card-${CSS.escape(reveal.id)}, #row-${CSS.escape(reveal.id)}`;
    let tries = 0;
    let flashEl: HTMLElement | undefined;
    let flashTimer: ReturnType<typeof setTimeout> | undefined;
    const attempt = () => {
      // Prefer the visible copy (desktop renders both a card and a table row); fall back
      // to the first match — jsdom has no layout, so offsetParent is null everywhere and
      // without the fallback this effect could never be tested.
      const matches = [...document.querySelectorAll<HTMLElement>(selector)];
      const el = matches.find((n) => n.offsetParent) ?? matches[0];
      if (!el) return false;
      const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
      // Restart the animation even when the class is still on from the previous reveal
      // of the same row (auto flash, then Xem within 1.9 s) — remove, reflow, re-add
      // (review UI-6 round 4).
      el.classList.remove('reveal-flash');
      void el.offsetWidth;
      el.classList.add('reveal-flash');
      flashEl = el;
      flashTimer = setTimeout(() => el.classList.remove('reveal-flash'), 1900);
      return true;
    };
    // A newer reveal takes over: the old timer must not strip the class from its flash.
    const cleanup = () => {
      clearTimeout(flashTimer);
      flashEl?.classList.remove('reveal-flash');
    };
    // Same-tab reveals (the common case) have their row mounted already — flash at once
    // instead of one poll-tick late. The interval covers cross-tab jumps whose target
    // view still has to mount (and the itinerary its extra day-switch render).
    // Except a Xem into Lịch trình: Itinerary first switches the phone pane from the map
    // back to the list (setTimeout 0). The card is already mounted but hidden, and
    // scrolling to it now would be a silent no-op that still ends the poll — the first
    // tick (50 ms) runs after the switch (review UI-6 round 6).
    if (!(reveal.tab === 'plan' && !reveal.auto) && attempt()) return cleanup;
    const timer = setInterval(() => {
      tries += 1;
      if (attempt() || tries >= 12) clearInterval(timer);
    }, 50);
    return () => {
      clearInterval(timer);
      cleanup();
    };
  }, [reveal]);

  // A trip the account does not have once the first sync is over (an old tab's URL after a
  // sign-in switch, a deleted trip): nothing left to wait for, so go to the list instead of
  // a dead end (#66). Until then the trip may simply not be here YET — loading shape.
  useEffect(() => {
    if (trip || !pulled) return;
    // The trip may have been created on another device since the last pull: pull once more
    // and say "not found" only if it is still missing (review PR #70 round 6).
    let cancelled = false;
    void syncNow().then(() => {
      // An app update is needed: sync did not run, so "not found" would hide the real cause.
      if (cancelled || useSync.getState().mustUpdate) return;
      if (useTrips.getState().trips.some((t) => t.id === id)) return;
      // Also the answer for a mistyped link to a trip that never existed (review PR #70).
      showToast('Không tìm thấy kế hoạch này trên tài khoản của bạn');
      navigate('/', { replace: true });
    });
    return () => {
      cancelled = true;
    };
  }, [trip, pulled, id]);
  if (!trip) {
    if (pulled && !mustUpdate) return null;
    // Retried by sync on reconnect / "Đồng bộ ngay": the trip appears or the redirect runs.
    return cannotPull || mustUpdate ? (
      <NotFound
        message={
          mustUpdate
            ? 'Cần cập nhật ứng dụng để tải kế hoạch này — bấm “Cập nhật” ở thanh bên dưới.'
            : 'Chưa tải được kế hoạch này — kiểm tra kết nối mạng rồi thử lại.'
        }
      />
    ) : (
      <StartSkeleton />
    );
  }

  const editedBooking = bookingEdit ? trip.bookings.find((b) => b.id === bookingEdit) : undefined;

  const openLogExpense = (activity?: Activity) =>
    setExpenseForm(
      activity ? { activityId: activity.id, category: activityToExpenseCategory(activity) } : {},
    );

  return (
    <>
      <TripHeader trip={trip} />
      {/* Phones: tabs docked at the bottom, in thumb reach (spec §2.2). Desktop: sticky
          under the header as before. */}
      <nav
        ref={navRef}
        aria-label="Chế độ xem kế hoạch"
        className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-14 lg:bottom-auto lg:border-t-0 lg:border-b lg:pb-0"
        style={{ zIndex: Z.bottomNav }}
      >
        <div className="mx-auto flex max-w-7xl gap-1 px-2 py-1.5 max-lg:[@media(max-height:480px)]:py-1 lg:gap-6 lg:px-4 lg:py-0">
          {
            // Issue #10: the planner (the trip's base) reads first, left to right; an
            // ongoing trip still OPENS on Hôm nay (initial screen above) — only the order changes.
            (
              [
                ['plan', 'Lịch trình', List],
                ['today', 'Hôm nay', CalendarCheck],
                ['bookings', 'Đặt chỗ', Ticket],
                ['expenses', 'Chi tiêu', Wallet],
                ['checklist', 'Chuẩn bị', Backpack],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => {
                  setScreen(key);
                  // A reveal is one-shot: a remounting Itinerary must not jump back to its
                  // day after the user navigated away and back (review UI-6 round 4).
                  setReveal(null);
                }}
                aria-current={screen === key}
                // Desktop: underlined tabs like the login screen — the old solid teal block
                // took a fifth of the bar and outweighed the page itself.
                className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-btn text-caption font-medium outline-none focus-visible:ring-2 focus-visible:ring-brand-500 max-lg:[@media(max-height:480px)]:min-h-9 max-lg:[@media(max-height:480px)]:gap-0 lg:-mb-px lg:flex-none lg:flex-row lg:gap-1.5 lg:rounded-none lg:border-b-[3px] lg:px-1 lg:text-sm ${
                  screen === key
                    ? 'bg-brand-100 text-brand-700 lg:border-brand-500 lg:bg-transparent lg:text-brand-800'
                    : 'text-slate-500 hover:bg-slate-100 lg:border-transparent lg:text-slate-500 lg:hover:bg-transparent lg:hover:text-slate-800'
                }`}
              >
                <Icon size={20} className="lg:size-4" strokeWidth={screen === key ? 2.4 : 2} />
                {label}
              </button>
            ))
          }
        </div>
      </nav>
      {/* Bottom padding clears the one speed dial present on every tab: pb = FAB bottom +
          56px height + 12px gap — portrait 4.75rem + 56px + 12px = 9rem, landscape phone
          3.75rem + 40px + 12px = 7rem, desktop bottom-6 + 56px + 12px = 5.75rem. Hành lý
          adds its own pb-24 for the docked add bar (the dial rides above that bar there). */}
      <main className="mx-auto max-w-7xl px-3 py-4 pb-[calc(9rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-[calc(5.75rem+env(safe-area-inset-bottom))]">
        {screen === 'today' && (
          <div className="mx-auto max-w-3xl">
            <TodayView
              trip={trip}
              onLogExpense={(a) => openLogExpense(a)}
              onOpenExpenses={() => setScreen('expenses')}
              onOpenBooking={setBookingEdit}
            />
          </div>
        )}
        {screen === 'plan' &&
          // An imported trip may carry no days (the schema has no minimum) — Itinerary
          // needs a day to show, so say so instead of crashing the page.
          (trip.days.length > 0 ? (
            <Itinerary
              trip={trip}
              onLogExpense={openLogExpense}
              reveal={reveal}
              onDayShown={onPlanDayShown}
              onOpenBooking={setBookingEdit}
            />
          ) : (
            <div className="mx-auto max-w-3xl">
              <EmptyState
                icon={CalendarX}
                title="Kế hoạch này chưa có ngày nào"
                hint="Lịch trình cần ít nhất một ngày để xếp hoạt động. Các tab khác vẫn dùng bình thường."
              />
            </div>
          ))}
        {screen === 'bookings' && (
          <div className="mx-auto max-w-3xl">
            <BookingsView
              trip={trip}
              reveal={reveal}
              onOpenExpense={(expenseId) => {
                setScreen('expenses');
                setReveal({ tab: 'expenses', id: expenseId });
              }}
              expenseEditor={expenseEditor}
            />
          </div>
        )}
        {screen === 'checklist' && (
          <div className="mx-auto max-w-3xl">
            <ChecklistView trip={trip} />
          </div>
        )}
        {screen === 'expenses' && (
          <div className="mx-auto max-w-3xl">
            <ExpensesView
              trip={trip}
              onAdd={(date) => setExpenseForm(date ? { date } : {})}
              onEdit={(e: Expense) => setExpenseForm({ edit: e })}
              reveal={reveal}
            />
          </div>
        )}
      </main>

      {/* One speed dial for the whole trip (owner decision, supersedes the per-tab
          contextual FABs of UI-5): every quick-add lives behind the same + button in the
          same corner on every tab — and it also closes the "quick expense" gap the
          contextual design left on Hôm nay/Đặt chỗ/Hành lý. Hidden during a sync conflict —
          it would sit on the resolution buttons. */}
      <SpeedDial
        hidden={hasConflicts}
        lifted={screen === 'checklist'}
        actions={[
          {
            key: 'activity',
            label: '+ Hoạt động',
            icon: CalendarPlus,
            tint: 'dial-activity',
            onSelect: () => {
              // days may be empty (imported trip) — the dialog needs a day to land on.
              if (trip.days.length === 0) {
                showToast('Kế hoạch chưa có ngày nào để thêm hoạt động');
                return;
              }
              const viewed =
                screen === 'plan' ? trip.days.find((d) => d.id === planDayRef.current) : undefined;
              setActivityAdd(
                (viewed ?? trip.days.find((d) => d.date === todayInVietnam()) ?? trip.days[0]!).id,
              );
            },
          },
          {
            key: 'expense',
            label: '+ Chi tiêu',
            icon: Wallet,
            tint: 'dial-expense',
            onSelect: () => setExpenseForm({}),
          },
          {
            key: 'booking',
            label: '+ Đặt chỗ',
            icon: Ticket,
            tint: 'dial-booking',
            onSelect: () => {
              // Same cap as the bookings tab's own disabled button — say why instead of
              // opening a form whose save would no-op (review UI-6 round 2).
              if (roomFor.bookings(trip) === 0) {
                showToast('Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới');
                return;
              }
              setBookingAdd(true);
            },
          },
          {
            key: 'item',
            label: '+ Chuẩn bị',
            icon: Backpack,
            tint: 'dial-item',
            onSelect: () => {
              if (roomFor.checklist(trip) === 0) {
                showToast('Đã đủ số món tối đa — xóa bớt món cũ để thêm mới');
                return;
              }
              setItemAdd(true);
            },
          },
        ]}
      />

      {expenseForm && (
        <ExpenseForm
          trip={trip}
          prefill={expenseForm}
          onClose={() => setExpenseForm(null)}
          addAction={{
            label: 'Xem',
            onClick: (expenseId) => {
              setScreen('expenses');
              setReveal({ tab: 'expenses', id: expenseId });
            },
          }}
          onAdded={(expenseId) => setReveal({ tab: 'expenses', id: expenseId, auto: true })}
        />
      )}

      {/* In-place quick-add dialogs (speed-dial flow B). Every save wrapper uses the
          synchronous-updater id capture of ExpenseForm, then confirms with the app's
          undo-toast idiom — plus a "Xem" action when the item landed on another tab, so
          navigating there is the user's choice, never a surprise. */}
      {activityAdd && trip.days.length > 0 && (
        <ActivityDialog
          days={trip.days}
          dayId={activityAdd}
          onClose={() => setActivityAdd(null)}
          near={nearPlace(trip, activityAdd)}
          onSave={(input, toDayId) => {
            let addedId: string | undefined;
            updateTrip(trip.id, (t) => {
              // Day gone (sync pull while the dialog was open): leave the trip untouched —
              // addActivity would still bump updatedAt and queue a no-op push (round 6).
              if (!t.days.some((d) => d.id === toDayId)) return t;
              const next = addActivity(t, toDayId, input);
              if (next !== t) {
                const day = next.days.find((d) => d.id === toDayId);
                addedId = day?.activities[day.activities.length - 1]?.id;
              }
              return next;
            });
            if (!addedId) {
              // The chosen day vanished (a sync pull removed it) while the dialog was open —
              // the dialog has already closed, so say why nothing was added.
              showToast('Không thêm được — ngày đã chọn không còn trong kế hoạch');
              return;
            }
            const id = addedId;
            showToast(
              `Đã thêm “${input.title}”`,
              () => updateTrip(trip.id, (t) => deleteActivity(t, id)),
              {
                label: 'Xem',
                onClick: () => {
                  setScreen('plan');
                  setReveal({ tab: 'plan', id });
                },
              },
            );
            // Auto-reveal: if the item is already on screen (same tab, same day) flash it
            // right away — no Xem tap needed. auto never hijacks the viewed day (review
            // round 5), so cross-day adds simply stay put and Xem remains the way over.
            setReveal({ tab: 'plan', id, auto: true });
          }}
          onDelete={() => {}}
        />
      )}

      {bookingAdd && (
        <BookingForm
          trip={trip}
          onClose={() => setBookingAdd(false)}
          onSave={(input) => {
            let addedId: string | undefined;
            updateTrip(trip.id, (t) => {
              // Diff against the store's current list, not the last render's — a sync pull
              // between render and save must not be mistaken for the new booking.
              const before = new Set(t.bookings.map((b) => b.id));
              const next = addBooking(t, input);
              if (next !== t) addedId = next.bookings.find((b) => !before.has(b.id))?.id;
              return next;
            });
            if (!addedId) {
              // The cap filled up (sync pull) while the form was open — say so instead of
              // closing silently, like the activity path (review UI-6 round 7).
              showToast('Đã đủ số đặt chỗ tối đa — xóa bớt để thêm mới');
              return;
            }
            const id = addedId;
            // One-tap expense logging (owner decision): a booking with a price offers
            // "Ghi chi …" in the toast. Never automatic — a booking is not a payment
            // (hotels are often paid at check-out). The bookingId link is the duplicate
            // guard: once an entry carries it, the offer cannot recreate the money.
            const undoAdd = () => updateTrip(trip.id, (t) => deleteBooking(t, id));
            const action = input.cost
              ? bookingExpenseAction(
                  (fn) => updateTrip(trip.id, fn),
                  id,
                  input.cost,
                  input.title,
                  expenseEditor,
                  false,
                  // A twin stops "Ghi chi": keep this add's undo, "Xem" shows the card,
                  // whose "Ghi chi" asks (review PR #115).
                  {
                    undo: undoAdd,
                    view: () =>
                      live.current
                        ? () => {
                            setScreen('bookings');
                            setReveal({ tab: 'bookings', id });
                          }
                        : undefined,
                  },
                )
              : {
                  label: 'Xem',
                  onClick: () => {
                    setScreen('bookings');
                    setReveal({ tab: 'bookings', id });
                  },
                };
            showToast(`Đã thêm đặt chỗ “${input.title}”`, undoAdd, action);
            setReveal({ tab: 'bookings', id, auto: true });
          }}
        />
      )}

      {editedBooking && (
        <BookingForm
          trip={trip}
          initial={editedBooking}
          onClose={() => setBookingEdit(null)}
          onSave={(input) => {
            const editId = editedBooking.id;
            let gone = false;
            let change: LinkedChange | null = null;
            updateTrip(trip.id, (t) => {
              // Deleted elsewhere (sync, another tab) while the form was open: do not
              // bump the trip for nothing — say why the edit went nowhere.
              if (!t.bookings.some((b) => b.id === editId)) {
                gone = true;
                return t;
              }
              const next = updateBooking(t, editId, input);
              change = linkedChange(t, next, editId);
              return next;
            });
            if (gone) showToast('Không lưu được — đặt chỗ này đã bị xóa');
            else announceLinkedChange((fn) => updateTrip(trip.id, fn), change);
          }}
        />
      )}

      {itemAdd && (
        <ChecklistItemDialog
          trip={trip}
          onClose={() => setItemAdd(false)}
          onSave={(text, group, note) => {
            let addedId: string | undefined;
            updateTrip(trip.id, (t) => {
              const next = addChecklistItem(t, text, group, note);
              if (next !== t) addedId = next.checklist[next.checklist.length - 1]?.id;
              return next;
            });
            if (!addedId) {
              showToast('Đã đủ số món tối đa — xóa bớt món cũ để thêm mới');
              return;
            }
            const id = addedId;
            showToast(
              `Đã thêm “${text}” vào danh sách chuẩn bị`,
              () => updateTrip(trip.id, (t) => removeChecklistItems(t, new Set([id]))),
              {
                label: 'Xem',
                onClick: () => {
                  setScreen('checklist');
                  setReveal({ tab: 'checklist', id });
                },
              },
            );
            setReveal({ tab: 'checklist', id, auto: true });
          }}
        />
      )}
    </>
  );
}

function TripHeader({ trip }: { trip: Trip }) {
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportTrip = async () => {
    setExporting(true);
    try {
      // The Excel writer is loaded only when the button is pressed (issue #94).
      const { XLSX_MIME, itineraryXlsx, itineraryXlsxName } =
        await import('../../lib/itineraryXlsx');
      const file = itineraryXlsxName(trip);
      downloadFile(file, itineraryXlsx(trip), XLSX_MIME);
      showToast(
        `Đã xuất lịch trình: ${file} — ${trip.days.length} ngày, ${trip.days.reduce((n, d) => n + d.activities.length, 0)} hoạt động, ${trip.bookings.length} đặt chỗ`,
      );
    } catch {
      // e.g. the lazy chunk is gone after a deploy while offline (PR #96 review).
      showToast('Không xuất được lịch trình — thử lại');
    } finally {
      setExporting(false);
    }
  };
  return (
    <header
      className="sticky top-0 border-b border-slate-200 bg-white"
      style={{ zIndex: Z.header }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-3 max-lg:[@media(max-height:480px)]:h-10">
        <a
          href="/"
          onClick={linkClick('/')}
          className="rounded-chip p-1.5 hover:bg-slate-100"
          title="Danh sách kế hoạch"
          aria-label="Danh sách kế hoạch"
        >
          <ArrowLeft size={18} />
        </a>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">{trip.name}</h1>
          <div className="truncate text-xs text-slate-500">
            {formatDateRange(trip.startDate, trip.endDate)} · {trip.days.length} ngày
          </div>
        </div>
        <TripHeaderActions
          exporting={exporting}
          onImport={() => setImporting(true)}
          onExport={exportTrip}
        />
        <SyncStatus />
        <AccountMenu />
      </div>
      <OfflineBar />
      {importing && (
        <Suspense fallback={null}>
          <ImportDialog trip={trip} onClose={() => setImporting(false)} />
        </Suspense>
      )}
    </header>
  );
}

const TripMap = lazy(() => import('../map/TripMap'));

/** After a card/table delete: focus the neighbour's visible ⋯ menu trigger (cards) or
 *  "Xóa" (table) — CSS hides one of the two views — else the first visible "Thêm hoạt
 *  động". Keeps keyboard users oriented near the removal point. */
function focusAfterDelete(neighbourId: string | undefined) {
  const visible = (el: HTMLElement) => (el.checkVisibility ? el.checkVisibility() : true);
  const pick = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].find(visible);
  const target =
    (neighbourId &&
      pick(
        `[data-menu-for="${CSS.escape(neighbourId)}"], [data-delete-for="${CSS.escape(neighbourId)}"]`,
      )) ||
    pick('[data-add-activity]');
  target?.focus();
}
// Lazy: the import feature (and its worker) is not part of the app shell (GĐ5).
import ImportDialog from '../../components/LazyImportDialog';

/** Day tabs win when the pointer is over them; otherwise the nearest card. */
const collision: CollisionDetection = (args) => {
  const tab = pointerWithin(args).find((c) => isDayDropId(c.id));
  if (tab) return [tab];
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => !isDayDropId(c.id)),
  });
};

const dndAccessibility = {
  screenReaderInstructions: {
    draggable:
      'Nhấn Space hoặc Enter để nhấc hoạt động, dùng phím mũi tên để di chuyển, Space/Enter để thả, Esc để hủy.',
  },
};

/** Legend for the day-coloured markers (1b): colour = the day, status = the glyph. */
function MapLegend({ dayIndex, bookings }: { dayIndex: number; bookings: boolean }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${dayBgCls(dayIndex)}`} />
        Màu ngày {dayIndex + 1}
      </span>
      <span className="inline-flex items-center gap-1">
        <span
          aria-hidden="true"
          className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-white ${dayBgCls(dayIndex)}`}
        >
          <Check size={9} strokeWidth={3} />
        </span>
        {STATUS_LABEL.done}
      </span>
      <span className="inline-flex items-center gap-1">
        <span
          aria-hidden="true"
          className={`h-2.5 w-2.5 rounded-full border-2 bg-white ${dayOutlineCls(dayIndex)}`}
        />
        {STATUS_LABEL.skipped}
      </span>
      {/* Bookings: a square, not a disc — the shape tells them apart, not the colour. */}
      {bookings && (
        <span className="inline-flex items-center gap-1">
          <span
            aria-hidden="true"
            className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border border-accent-600 bg-accent-100 text-accent-800"
          >
            <Ticket size={9} strokeWidth={2.5} />
          </span>
          Đặt chỗ
        </span>
      )}
    </div>
  );
}

/** A known place of this day (or else the trip) to start the pick-map from. */
function nearPlace(trip: Trip, dayId: string) {
  const firstPlace = (days: Trip['days']) =>
    days.flatMap((d) => d.activities).find((a) => a.place)?.place;
  return firstPlace(trip.days.filter((d) => d.id === dayId)) ?? firstPlace(trip.days) ?? null;
}

function initialDay(trip: Trip): number {
  const i = trip.days.findIndex((d) => d.date === todayInVietnam());
  return Math.max(i, 0);
}

function Itinerary({
  trip,
  onLogExpense,
  reveal,
  onDayShown,
  onOpenBooking,
}: {
  trip: Trip;
  onLogExpense: (activity: Activity) => void;
  reveal: { tab: string; id: string; auto?: boolean } | null;
  onDayShown?: (dayId: string) => void;
  onOpenBooking: (bookingId: string) => void;
}) {
  const updateTrip = useTrips((s) => s.updateTrip);
  const [importing, setImporting] = useState(false);
  const update = (fn: (t: Trip) => Trip) => updateTrip(trip.id, fn);

  const [dayIndexRaw, setDayIndex] = useState(() => initialDay(trip));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const handledReveal = useRef<typeof reveal>(null);
  const [view, setView] = useState<ListView>('cards');
  // Phones show list OR map; the reveal below switches back to the list.
  const [pane, setPane] = useState<'list' | 'map'>('list');
  // Speed-dial "Xem" on an activity: the day it landed on may not be the one on screen
  // (the add dialog defaults to today but the user can pick any day). Jump there first —
  // TripPage's reveal effect then scrolls the card into view and flashes it.
  useEffect(() => {
    // auto reveals (fired right at save) never hijack the day on screen — they flash only
    // when the card is already in view. Xem (auto undefined) is the deliberate jump.
    // Each Xem jumps once: later trip edits re-run this effect but must not pull the
    // user back off the day they moved to (review UI-6 round 4).
    if (!reveal || reveal.tab !== 'plan' || reveal.auto || handledReveal.current === reveal) return;
    const idx = trip.days.findIndex((d) => d.activities.some((a) => a.id === reveal.id));
    if (idx < 0) return;
    // Deferred to a macrotask: react-hooks/set-state-in-effect (rightly) bans synchronous
    // setState here, and the reveal poll in TripPage keeps retrying for 600 ms anyway —
    // one extra tick before the day switch costs nothing.
    const t = setTimeout(() => {
      handledReveal.current = reveal;
      setDayIndex((cur) => (cur === idx ? cur : idx));
      // Phone map pane: the list (and the card) is hidden behind it — show the list, or
      // the scroll + flash happen out of sight (review UI-6 round 5).
      setPane('list');
      // A selection on another day would leave the map/popup on a stale activity — clear
      // it like a manual day switch does (selectDay), keep one on the target day.
      setSelectedId((cur) =>
        cur && trip.days[idx]!.activities.some((a) => a.id === cur) ? cur : null,
      );
    }, 0);
    return () => clearTimeout(t);
  }, [reveal, trip]);
  // Bumped on every pick (even of the same activity) so the map re-opens its popup.
  const [selectTick, setSelectTick] = useState(0);
  const select = (id: string) => {
    setSelectedId(id);
    setSelectTick((n) => n + 1);
  };
  // The map library is ~300 KB: on phones, fetch it only once the map tab is opened,
  // then keep it mounted so switching tabs back and forth is instant.
  const isDesktop = useMediaQuery(LG_QUERY);
  const [mapOpened, setMapOpened] = useState(false);
  const loadMap = isDesktop || mapOpened;
  const [editing, setEditing] = useState<{ activity?: Activity } | null>(null);
  /** Card / table "Xóa": delete now, undo from the toast (back in place, expenses re-linked). */
  const removeActivity = (a: Activity) => {
    const at = findActivity(trip, a.id);
    if (!at) return;
    const linked = trip.expenses.filter((e) => e.activityId === a.id).map((e) => e.id);
    // Keyboard focus would fall to <body> with the removed button: hand it to the next
    // activity's "Xóa" (then the previous one, then "Thêm hoạt động") — review PR #38.
    const acts = at.day.activities;
    const neighbour = acts[at.index + 1] ?? acts[at.index - 1];
    update((t) => deleteActivity(t, a.id));
    if (selectedId === a.id) setSelectedId(null);
    setTimeout(() => focusAfterDelete(neighbour?.id));
    showToast(`Đã xóa “${a.title}”`, () =>
      update((t) => restoreActivity(t, at.day.id, at.index, a, linked)),
    );
  };

  const dayIndex = Math.min(dayIndexRaw, trip.days.length - 1);
  const day = trip.days[dayIndex]!;
  // Bookings ride in the day's timeline as fixed, read-only rows (owner decision —
  // mockup booking-timeline.html): read from trip.bookings, never copied into activities.
  const events = bookingEventsOn(trip.bookings, day.date);
  const timeline = mergeTimeline(day.activities, events);
  // Bookings of this day that have a place get a (square) marker on the map.
  const placedBookings = new Set(events.filter((e) => e.booking.place).map((e) => e.booking.id))
    .size;
  // Skipped activities stay on the map (outlined marker) but are not stops still to
  // visit: the map button and the "chưa tọa độ" hint count only the remaining ones.
  const mappable = day.activities.filter((a) => a.status !== 'skipped');
  const onMap = mappable.filter((a) => a.place).length;
  const noCoords = mappable.filter((a) => !a.place);
  // What the map actually DRAWS (skipped included): decides map vs. empty hint + legend,
  // so an all-skipped day still shows its outlined markers and what they mean.
  const drawn = day.activities.some((a) => a.place) || placedBookings > 0;
  useEffect(() => onDayShown?.(day.id), [day.id, onDayShown]);
  // Skipped stops drawn on the map — named on the phone summary so its numbers match it.
  const skippedOnMap = day.activities.filter((a) => a.status === 'skipped' && a.place).length;
  const openMap = () => {
    setPane('map');
    setMapOpened(true);
  };

  const saveActivity = (input: ActivityInput, toDayId: string) => {
    const current = editing?.activity;
    if (!current) {
      update((t) => addActivity(t, toDayId, input));
      return;
    }
    update((t) => {
      const updated = updateActivity(t, current.id, input);
      return toDayId === day.id ? updated : moveActivity(updated, current.id, toDayId);
    });
    if (toDayId !== day.id) setSelectedId(null);
  };

  // Bring the selected card into view (e.g. after clicking its marker).
  useEffect(() => {
    if (!selectedId) return;
    // Card and table row both exist on desktop; scroll whichever is visible.
    [`card-${selectedId}`, `row-${selectedId}`]
      .map((id) => document.getElementById(id))
      .find((el) => el?.offsetParent)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const drop = resolveDrop(day, String(active.id), over ? String(over.id) : null);
    if (!drop) return;
    update((t) => moveActivity(t, String(active.id), drop.toDayId, drop.toIndex));
    if (drop.toDayId !== day.id && selectedId === active.id) setSelectedId(null);
  };

  const selectDay = (i: number) => {
    // Re-selecting the current day (click, Home on day 1…) keeps the selected activity.
    // Compared with the RAW index: a stale one (trip shortened → shown clamped) must still
    // be overwritten by the click, or the view jumps when the trip grows again.
    if (i === dayIndexRaw) return;
    setDayIndex(i);
    setSelectedId(null);
  };

  return (
    <>
      <Segmented label="Lịch trình hoặc bản đồ" className="mb-3 grid grid-cols-2 lg:hidden">
        <Segment active={pane === 'list'} onClick={() => setPane('list')}>
          <List size={14} />
          Lịch trình
        </Segment>
        <Segment active={pane === 'map'} onClick={openMap}>
          <MapIcon size={14} />
          Bản đồ
        </Segment>
      </Segmented>

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragEnd={onDragEnd}
        accessibility={dndAccessibility}
      >
        <DayTabs
          days={trip.days}
          current={dayIndex}
          today={todayInVietnam()}
          onSelect={selectDay}
        />

        <div
          className={`lg:grid lg:gap-4 ${
            view === 'table'
              ? // Table needs the width; the map just stays as a small overview beside it.
                'lg:grid-cols-[minmax(0,1fr)_minmax(240px,25%)]'
              : 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]'
          }`}
        >
          <section className={pane === 'map' ? 'hidden lg:block' : ''}>
            <DayHeader
              day={day}
              index={dayIndex}
              view={view}
              onViewChange={setView}
              onRename={(title) => update((t) => setDayTitle(t, day.id, title))}
              onSortByTime={() => update((t) => sortDayByTime(t, day.id))}
            />
            {/* Phones: a one-line map summary instead of an embedded mini-map (spec §5.2:
                a map canvas over the list would swallow vertical scrolling). */}
            {(day.activities.length > 0 || placedBookings > 0) && (
              <button
                type="button"
                onClick={openMap}
                // Short text so it stays one line at 360 px (B5); the full sentence is the
                // accessible name.
                aria-label={`Xem bản đồ: ${onMap}/${mappable.length} điểm trên bản đồ${
                  noCoords.length > 0 ? `, ${noCoords.length} chưa có tọa độ` : ''
                }${skippedOnMap > 0 ? `, ${skippedOnMap} điểm bỏ qua` : ''}${
                  placedBookings > 0 ? `, ${placedBookings} đặt chỗ` : ''
                }`}
                className="mb-2 flex min-h-11 w-full items-center gap-2 rounded-btn border border-slate-200 bg-white px-3 text-sm whitespace-nowrap text-slate-600 lg:hidden"
              >
                <MapIcon size={16} className="shrink-0 text-brand-700" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-left" data-testid="map-summary">
                  {onMap}/{mappable.length} điểm
                  {noCoords.length > 0 && (
                    <span className="text-amber-700"> · {noCoords.length} chưa tọa độ</span>
                  )}
                  {skippedOnMap > 0 && <> · {skippedOnMap} bỏ qua</>}
                  {placedBookings > 0 && <> · {placedBookings} đặt chỗ</>}
                </span>
                <span className="shrink-0 font-medium text-brand-700">Xem bản đồ →</span>
              </button>
            )}
            <SortableContext items={day.activities} strategy={verticalListSortingStrategy}>
              {/* Timeline (mockup A): each card draws its own rail segments around its
                  order dot (ActivityCard `first` / `last`), so the rail starts at the first
                  dot and ENDS at the last one, whatever the last card's height. Booking
                  rows sit on the same rail by time; they are not sortable items, and the
                  activities keep their own numbering. */}
              <div className={`relative ${view === 'table' ? 'lg:hidden' : ''}`}>
                <div className="space-y-2.5">
                  {timeline.map((item, i) => {
                    const first = i === 0;
                    const last = i === timeline.length - 1;
                    if (item.kind === 'booking') {
                      const b = item.event.booking;
                      const anchor =
                        timeline.findIndex(
                          (x) => x.kind === 'booking' && x.event.booking.id === b.id,
                        ) === i;
                      return (
                        <BookingTimelineRow
                          key={item.event.key}
                          event={item.event}
                          first={first}
                          last={last}
                          anchorId={anchor ? `card-${bookingSelectId(b.id)}` : undefined}
                          selected={selectedId === bookingSelectId(b.id)}
                          onOpen={() => onOpenBooking(b.id)}
                        />
                      );
                    }
                    const a = item.activity;
                    return (
                      <SortableActivityCard
                        key={a.id}
                        activity={a}
                        index={item.index}
                        dayIndex={dayIndex}
                        first={first}
                        last={last}
                        selected={a.id === selectedId}
                        onSelect={() => select(a.id)}
                        onEdit={() => setEditing({ activity: a })}
                        onDelete={() => removeActivity(a)}
                        onLogExpense={() => onLogExpense(a)}
                      />
                    );
                  })}
                </div>
              </div>
            </SortableContext>
            {day.activities.length === 0 && timeline.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-card border border-dashed border-slate-300 bg-white/60 px-3 py-2.5">
                <p className="grow text-center text-sm text-slate-500">
                  Chưa có hoạt động trong ngày này.
                </p>
                {/* #77: one group, so a narrow row wraps both buttons together under the
                    text instead of splitting them. On a phone the tighter side padding fits
                    both on one row from ~375 px; narrower, they stack centred in the box, so
                    labels never squeeze to two lines and the floating "+" on the right stays
                    clear. The text is centred in whatever width it gets (grow); `mx-auto`
                    centres the group when it sits on its own line, and is 0 beside the text. */}
                <div className="mx-auto flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    data-add-activity=""
                    className={`${btnPrimary} max-sm:px-2`}
                    onClick={() => setEditing({})}
                  >
                    <Plus size={16} /> Thêm hoạt động
                  </button>
                  <button
                    type="button"
                    className={`${btnSecondary} max-sm:px-2`}
                    onClick={() => setImporting(true)}
                  >
                    <FileUp size={16} /> Nhập vào ngày này
                  </button>
                </div>
              </div>
            )}
            {timeline.length === 0 && (
              <EmptyState
                icon={CalendarPlus}
                title="Chưa có hoạt động nào trong ngày này"
                hint="Thêm từng hoạt động, hoặc dán/nhập lịch trình — ô “Gán ngày” điền sẵn ngày này cho các dòng chưa có ngày."
                actions={
                  <>
                    <button
                      type="button"
                      data-add-activity=""
                      className={btnPrimary}
                      onClick={() => setEditing({})}
                    >
                      <Plus size={16} /> Thêm hoạt động
                    </button>
                    <button
                      type="button"
                      className={btnSecondary}
                      onClick={() => setImporting(true)}
                    >
                      <FileUp size={16} /> Nhập vào ngày này
                    </button>
                  </>
                }
              />
            )}
            {view === 'table' && (
              <div className="hidden lg:block">
                <ActivityTable
                  activities={day.activities}
                  events={events}
                  onOpenBooking={onOpenBooking}
                  dayIndex={dayIndex}
                  selectedId={selectedId}
                  onSelect={select}
                  onEdit={(activity) => setEditing({ activity })}
                  onDelete={removeActivity}
                />
              </div>
            )}
            {/* An empty day's card already offers "Thêm hoạt động". */}
            {day.activities.length > 0 && (
              <button
                type="button"
                data-add-activity=""
                onClick={() => setEditing({})}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-btn border-2 border-dashed border-field py-3 text-sm font-medium text-slate-500 hover:border-brand-400 hover:text-brand-700"
              >
                <Plus size={16} />
                Thêm hoạt động
              </button>
            )}
            <OutsidePlanSection trip={trip} onOpenBooking={onOpenBooking} />
          </section>
          <section className={pane === 'list' ? 'hidden lg:block' : ''}>
            <div className="lg:sticky lg:top-18">
              {!drawn ? (
                // No point of this day has coordinates: a short hint instead of an empty
                // map of half of South-East Asia (and the map library is not loaded).
                <div
                  data-testid="map-empty"
                  className="flex flex-col items-center rounded-card border-2 border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center"
                >
                  <MapIcon size={28} className="text-slate-300" aria-hidden="true" />
                  <p className="mt-2 font-medium text-slate-600">Chưa có điểm nào trên bản đồ</p>
                  <p className="mt-1 max-w-xs text-sm text-slate-500">
                    Thêm địa điểm cho hoạt động — tìm tên hoặc dán link Google Maps — để thấy lộ
                    trình của ngày ở đây.
                  </p>
                </div>
              ) : (
                <div className="isolate h-[calc(100dvh-250px)] min-h-72 overflow-hidden rounded-card border border-slate-200 bg-slate-200 lg:h-[calc(100dvh-160px)]">
                  {loadMap && (
                    <SectionBoundary label="bản đồ">
                      {/* The map chunk lazy-loads: a skeleton in the map's own shape (grey
                          tile blocks + a pin) instead of a blank rectangle — the container
                          already fixes the height, so h-full fills it exactly. */}
                      <Suspense
                        fallback={
                          <div
                            aria-busy="true"
                            data-testid="map-skeleton"
                            className="relative h-full w-full overflow-hidden bg-slate-200"
                          >
                            <p role="status" className="sr-only">
                              Đang tải bản đồ…
                            </p>
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 grid grid-cols-3 grid-rows-2"
                            >
                              {[0, 1, 2, 3, 4, 5].map((i) => (
                                <div
                                  key={i}
                                  className="border border-slate-300/60 bg-slate-200 motion-safe:animate-pulse"
                                />
                              ))}
                            </div>
                            <MapIcon
                              aria-hidden="true"
                              size={28}
                              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-slate-400"
                            />
                          </div>
                        }
                      >
                        <TripMap
                          dayId={day.id}
                          dayIndex={dayIndex}
                          activities={day.activities}
                          bookings={events}
                          selectedId={selectedId}
                          selectTick={selectTick}
                          onSelect={select}
                          onOpenBooking={onOpenBooking}
                        />
                      </Suspense>
                    </SectionBoundary>
                  )}
                </div>
              )}
              {drawn && <MapLegend dayIndex={dayIndex} bookings={placedBookings > 0} />}
              {noCoords.length > 0 && (
                <div className="mt-3 rounded-card border border-amber-200 bg-amber-50 p-3 text-sm">
                  <p className="font-medium text-amber-900">
                    {noCoords.length} điểm chưa có trên bản đồ
                  </p>
                  <ul className="mt-1 space-y-1">
                    {noCoords.map((a) => {
                      const link = safeHttpUrl(a.link);
                      return (
                        <li key={a.id} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-slate-700">{a.title}</span>
                          {link && (
                            <a
                              href={link}
                              target="_blank"
                              rel="noreferrer"
                              className="flex min-h-11 items-center px-1 text-xs font-medium text-brand-700"
                            >
                              Mở link
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditing({ activity: a })}
                            className="flex min-h-11 items-center px-1 text-xs font-medium text-brand-700"
                          >
                            Tìm tọa độ
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </div>
      </DndContext>

      {importing && (
        <Suspense fallback={null}>
          <ImportDialog trip={trip} defaultDate={day.date} onClose={() => setImporting(false)} />
        </Suspense>
      )}

      {editing && (
        <ActivityDialog
          days={trip.days}
          dayId={day.id}
          activity={editing.activity}
          onClose={() => setEditing(null)}
          onSave={saveActivity}
          near={nearPlace(trip, day.id)}
          onDelete={() =>
            editing.activity && update((t) => deleteActivity(t, editing.activity!.id))
          }
        />
      )}
    </>
  );
}
