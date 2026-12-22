import { rememberedMethod } from '../expenses/paymentMemory';
import { bookingExpenseFields } from '../../lib/bookingSpread';
import { formatDayMonth } from '../../lib/dates';
import { findUnlinkedTwin } from '../../lib/expenseDuplicate';
import { formatVnd, formatVndShort } from '../../lib/money';
import { paymentMethodLabel } from '../expenses/categories';
import { dismissToast, showToast, useToast } from '../../store/toast';
import {
  addExpense,
  deleteExpense,
  relinked,
  restoreExpense,
  updateBooking,
  updateExpense,
} from '../../store/tripOps';
import type { Booking, Expense, Trip } from '../../types/trip';

/**
 * One-tap expense logging from a booking's price (owner decision): never automatic —
 * a booking is not a payment (hotels are often paid at check-out). The toast offers
 * "Ghi chi …" once; the bookingId link on the created entry is the duplicate guard,
 * so the same money can never land twice even if the action fires again somehow.
 *
 * Add the booking's cost as a linked expense — a no-op when one already carries the link.
 * A stay / rental is marked to spread over its nights / days (bookingSpread.ts).
 */
export function logBookingExpenseOnce(trip: Trip, booking: Booking): Trip {
  if (!booking.cost) return trip;
  if (trip.expenses.some((e) => e.bookingId === booking.id)) return trip;
  return addExpense(trip, {
    ...bookingExpenseFields(booking),
    // A booking's cost is settled ahead: fixed, left out of "Phát sinh mỗi ngày".
    fixed: true,
    paymentMethod: booking.payment ?? rememberedMethod(),
    note: booking.title,
    bookingId: booking.id,
  });
}

/**
 * The "Ghi chi …" toast action of a freshly added booking. Confirms only what really
 * happened (review PR #55): a cap-full list, a booking deleted meanwhile, a price removed
 * or an entry already linked each get their own message instead of a false "Đã ghi chi".
 * The success toast carries "Hoàn tác" for the expense it just created — the booking's
 * own add-undo is replaced by it, so a mistaken tap must stay reversible.
 */
export function bookingExpenseAction(
  update: (fn: (t: Trip) => Trip) => void,
  bookingId: string,
  cost: number,
  title: string,
  /** The trip page's "open this expense's edit form" (plan #79), asked for when "Ghi chi"
   *  is tapped: that can be after the page has gone (the action is `keep`), and then it
   *  returns undefined — no "Sửa" that would open nothing (review PR #82). */
  editor?: () => ((expenseId: string) => void) | undefined,
  /** Issue #108: log even next to a hand-logged twin — the card's "Khoản ghi trùng?" said
   *  "Tiếp tục ghi khoản mới". Otherwise such a twin stops it (the toast cannot ask). */
  allowTwin = false,
  /** The add-booking toast's own pieces for the "twin" outcome (review PR #115): that toast
   *  replaces "Đã thêm đặt chỗ", so it keeps its "Hoàn tác" (`undo`, the add's — its text
   *  says the booking was added) and offers "Xem". `view` returns undefined once the page
   *  that would show the choice is gone — asked when the toast is made AND again on the
   *  "Xem" tap, which can come later. */
  onTwin?: {
    undo?: () => void;
    view?: () => ((twin: Expense) => void) | undefined;
  },
) {
  return {
    label: `Ghi chi ${formatVnd(cost)}`,
    // Touches only the store: still valid after leaving the trip page.
    keep: true,
    onClick: () => {
      // An object, not a let: TypeScript cannot see assignments made inside the updater
      // closure and would narrow a plain variable to its initial value.
      const out: {
        result: 'ok' | 'gone' | 'nocost' | 'linked' | 'full' | 'twin';
        twin?: Expense;
      } = { result: 'gone' };
      let expenseId: string | undefined;
      let method: Expense['paymentMethod'] | undefined;
      let amount = cost;
      update((t) => {
        const booking = t.bookings.find((b) => b.id === bookingId);
        if (!booking) return t;
        if (!booking.cost) {
          out.result = 'nocost';
          return t;
        }
        if (t.expenses.some((e) => e.bookingId === bookingId)) {
          out.result = 'linked';
          return t;
        }
        const twin = allowTwin ? undefined : findUnlinkedTwin(t, booking);
        if (twin) {
          out.result = 'twin';
          out.twin = twin;
          return t;
        }
        const next = logBookingExpenseOnce(t, booking);
        if (next === t) {
          out.result = 'full';
          return t;
        }
        out.result = 'ok';
        amount = booking.cost;
        const made = next.expenses.find((e) => e.bookingId === bookingId);
        expenseId = made?.id;
        method = made?.paymentMethod;
        return next;
      });
      const r = out.result;
      if (r === 'ok') {
        const id = expenseId;
        const edit = editor?.();
        const label = method ? ` · ${paymentMethodLabel(method)}` : '';
        showToast(
          `Đã ghi chi ${formatVnd(amount)} cho “${title}”${label}`,
          () =>
            update((t) => (id && t.expenses.some((e) => e.id === id) ? deleteExpense(t, id) : t)),
          id && edit
            ? {
                label: 'Sửa',
                onClick: () => {
                  // The form takes over: this toast's "Hoàn tác" would delete the entry just
                  // edited, not undo the edit — close it (review PR #82). Only this toast: a
                  // "đã bị xóa" one the editor may show stays.
                  const self = useToast.getState().toast?.id;
                  edit(id);
                  if (self !== undefined) dismissToast(self);
                },
              }
            : undefined,
        );
      } else if (r === 'full') showToast('Không ghi được — đã đủ số khoản chi tối đa');
      else if (r === 'linked') showToast('Khoản chi của đặt chỗ này đã được ghi rồi');
      else if (r === 'nocost') showToast('Không ghi được — đặt chỗ này không còn giá');
      else if (r === 'twin' && out.twin) {
        const twin = out.twin;
        const view = onTwin?.view?.();
        // Not "ghi tay": an entry left by a deleted booking is tied to nothing too.
        const how = twin.source === 'import' ? 'nhập từ file' : 'chưa gắn đặt chỗ';
        const had = `${formatVnd(twin.amount)} ngày ${formatDayMonth(twin.date)} (${how})`;
        const next = view ? 'Bấm “Xem” để chọn.' : 'Mở thẻ đặt chỗ để chọn.';
        showToast(
          // With the add's "Hoàn tác" the text leads with the add, so that button reads as
          // undoing it — not as "never mind the expense" (nothing was logged).
          onTwin?.undo
            ? `Đã thêm đặt chỗ “${title}”, chưa ghi chi — đã có ${had}. ${next}`
            : `Khoản ghi trùng? Đã có ${had} — chưa ghi thêm. ${next}`,
          onTwin?.undo,
          view
            ? {
                label: 'Xem',
                onClick: () => {
                  const now = onTwin?.view?.();
                  if (now) now(twin);
                  else showToast('Mở thẻ đặt chỗ để chọn khoản ghi trùng.');
                },
              }
            : undefined,
        );
      } else showToast('Không ghi được — đặt chỗ này đã bị xóa');
    },
  };
}

/** An unlinked expense's unit by its category: a stay ('Lưu trú') counts nights. */
export const expenseSpreadUnit = (category: string): string =>
  category === 'stay' ? 'đêm' : 'ngày';

/** A booking's unit: a hotel counts nights, anything else days (decision #8). */
export const bookingSpreadUnit = (type: string): string => (type === 'hotel' ? 'đêm' : 'ngày');

/**
 * An expense's unit everywhere it is shown (list chip, toast, forms — decision #8): by its
 * booking's type while linked, else by its category.
 */
export function spreadUnitOf(
  e: Pick<Expense, 'category' | 'bookingId'>,
  bookings: Pick<Booking, 'id' | 'type'>[],
): string {
  const b = e.bookingId ? bookings.find((x) => x.id === e.bookingId) : undefined;
  return b ? bookingSpreadUnit(b.type) : expenseSpreadUnit(e.category);
}

/** One day's share: "130k/ngày" — "~" when the split is not exact (remainder on the last day). */
export const perDayText = (amount: number, days: number, unit: string): string =>
  // Less than 1đ a day would round to "~0đ" (review PR #64).
  amount < days
    ? `dưới 1đ/${unit}`
    : `${amount % days ? '~' : ''}${formatVndShort(Math.round(amount / days))}/${unit}`;

/** Same stored fields (an absent key and an undefined one count as equal). */
function sameFields<T extends object>(a: T | undefined, b: T): boolean {
  if (!a) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T>;
  // By value: a sync pull hands back copies of nested objects (place). Keys are sorted
  // first — the same value with keys in another order is not an edit (review PR #70).
  const canon = (v: unknown) =>
    JSON.stringify(v, (_, x: unknown) =>
      x && typeof x === 'object' && !Array.isArray(x)
        ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0)))
        : x,
    );
  return [...keys].every((k) => canon(a[k]) === canon(b[k]));
}

export type LinkedChange = {
  /** The booking as it was before the edit (what "Hoàn tác" puts back). */
  booking: Booking;
  /** The booking right after the edit — undo only while it is still this. */
  edited: Booking;
  before: Expense;
  after: Expense | undefined;
  /** Entries this edit unlinked (a removed price unlinks duplicates too), as they were
   *  before it — undo relinks them. */
  unlinked: Expense[];
};

/** What a booking edit (prev → next trip) did to its linked expense — null when none. */
export function linkedChange(prev: Trip, next: Trip, bookingId: string): LinkedChange | null {
  const booking = prev.bookings.find((b) => b.id === bookingId);
  const before = prev.expenses.find((e) => e.bookingId === bookingId);
  const edited = next.bookings.find((b) => b.id === bookingId);
  if (!booking || !before || !edited) return null;
  return {
    booking,
    edited,
    before,
    after: next.expenses.find((e) => e.id === before.id),
    unlinked: prev.expenses
      .filter((e) => e.bookingId === bookingId)
      .filter((e) => next.expenses.some((x) => x.id === e.id && !x.bookingId)),
  };
}

/**
 * Toast for a booking edit that moved its linked expense (mockup booking-rental-split §2).
 * Silent when the entry did not change. "Hoàn tác" puts back the booking AND the entry
 * fields the edit moved; a removed price keeps the entry, unlinked, and offers "Xóa luôn".
 */
export function announceLinkedChange(
  update: (fn: (t: Trip) => Trip) => void,
  change: LinkedChange | null,
): void {
  if (!change?.after) return;
  const { booking, edited, before, after, unlinked } = change;
  // "Hoàn tác": the booking as it was, and the entry fields this edit moved — a hand edit
  // made meanwhile is not thrown away (review PR #64); a removed price is relinked.
  // Returns whether it undid anything: the method-switch toast chains it (PR #96 review).
  const undo = (): boolean => {
    const out = { stale: false };
    update((t) => {
      const current = t.bookings.find((b) => b.id === booking.id);
      if (!current) return t;
      // Edited again since (a second save that did not move the entry shows no new toast,
      // so this one is still up): undoing would silently throw that edit away (review
      // PR #64) — refuse and say so instead.
      if (!sameFields(current, edited)) {
        out.stale = true;
        return t;
      }
      // Optional keys spelled out first: a field the edit ADDED must go away again.
      const blank = {
        end: undefined,
        code: undefined,
        place: undefined,
        note: undefined,
        payment: undefined,
      };
      // updateBooking moves back each entry field the edit moved and that is still what
      // the edit left — a field set by hand meanwhile (amount, note, method…) is kept,
      // the others are not left behind at the edited values (review PR #64).
      const next = updateBooking(
        t,
        booking.id,
        { ...blank, cost: undefined, ...booking },
        { undo: true },
      );
      // A removed price is undone by relinking every entry it unlinked, even a hand-edited
      // one or a duplicate (review PR #64).
      if (!unlinked.length) return next;
      return {
        ...next,
        expenses: next.expenses.map((e) => {
          const was = unlinked.find((u) => u.id === e.id);
          return was && !e.bookingId ? relinked(e, booking.id, was) : e;
        }),
      };
    });
    if (out.stale) showToast('Không hoàn tác được — đặt chỗ đã được sửa tiếp');
    return !out.stale;
  };
  if (!after.bookingId) {
    // A price cleared by mistake must not cut the link for good (review PR #64): undo
    // brings it back; "Xóa luôn" stays for a price that really is gone.
    // Every entry the removed price unlinked (duplicates too), not just the first —
    // "Xóa luôn" deletes them all and the toasts sum them (review PR #70).
    const paid = unlinked.reduce((sum, e) => sum + e.amount, 0);
    const many = unlinked.length > 1 ? `${unlinked.length} khoản chi` : 'Khoản chi';
    showToast(`Đã bỏ giá. ${many} ${formatVnd(paid)} vẫn giữ`, undo, {
      label: 'Xóa luôn',
      keep: true,
      // Reversible like every delete (review PR #70): "Hoàn tác" puts the entries back where
      // they were, then undoes the price removal (price back, entries relinked).
      onClick: () => {
        const ids = new Set(unlinked.map((e) => e.id));
        const out: { gone: { index: number; e: Expense }[] } = { gone: [] };
        update((t) => {
          // Only entries still unlinked — one relinked or re-logged meanwhile is not touched.
          out.gone = t.expenses.flatMap((e, index) =>
            ids.has(e.id) && !e.bookingId ? [{ index, e }] : [],
          );
          return out.gone.reduce((next, g) => deleteExpense(next, g.e.id), t);
        });
        const gone = out.gone;
        if (!gone.length) return;
        const total = gone.reduce((sum, g) => sum + g.e.amount, 0);
        showToast(`Đã bỏ giá và xóa khoản chi ${formatVnd(total)}`, () => {
          const back = { lost: false };
          update((t) => {
            // Ascending original index: each one goes back exactly where it was.
            const r = gone.reduce((next, g) => restoreExpense(next, g.index, g.e), t);
            back.lost = gone.some((g) => !r.expenses.some((e) => e.id === g.e.id));
            return r;
          });
          undo();
          if (back.lost) showToast('Không khôi phục được khoản chi — đã đủ số khoản chi tối đa');
        });
      },
    });
    return;
  }
  const keys = ['amount', 'date', 'category', 'spreadDays'] as const;
  const methodChanged = before.paymentMethod !== after.paymentMethod;
  // The booking got a new method the entry did not take (it had none before, or the entry's
  // was set by hand — updateBooking leaves both alone): say which one the entry still has,
  // or the report by method differs from the booking silently (review PR #82).
  const methodKept =
    !!edited.payment &&
    edited.payment !== booking.payment &&
    after.paymentMethod !== edited.payment;
  const keptText = `vẫn ghi ${paymentMethodLabel(after.paymentMethod)}`;
  // One tap to apply the booking's method anyway (review PR #82): the rule above stays (an
  // entry's method is never overwritten silently), but fixing it no longer needs the form.
  // Store-only (keep): still valid after leaving the trip page.
  const applyMethod =
    methodKept && edited.payment
      ? (withUndo?: () => boolean) =>
          methodSwitch(update, after.id, edited.id, after.paymentMethod, edited.payment!, withUndo)
      : undefined;
  if (keys.every((k) => before[k] === after[k]) && !methodChanged) {
    // The booking's price / dates / type changed, but the entry kept what was set by hand
    // (updateBooking): say so, or the report differs from the booking silently (review PR #64).
    const was = bookingExpenseFields(booking);
    const now = bookingExpenseFields(edited);
    if (keys.some((k) => was[k] !== now[k]))
      showToast(
        `Khoản chi ${formatVnd(after.amount)} giữ nguyên phần bạn đã tự sửa${methodKept ? ` · ${keptText}` : ''}`,
        undefined,
        applyMethod?.(),
      );
    else if (methodKept)
      showToast(`Khoản chi ${formatVnd(after.amount)} ${keptText}`, undefined, applyMethod?.());
    return;
  }
  // Unit by the booking's type, like the list's chip (decision #8).
  const spread = after.spreadDays
    ? ` · chia ${after.spreadDays} ${bookingSpreadUnit(edited.type)}`
    : '';
  const amount =
    before.amount === after.amount
      ? formatVnd(after.amount)
      : `${formatVnd(before.amount)} → ${formatVnd(after.amount)}`;
  const via = methodChanged
    ? ` · ${paymentMethodLabel(after.paymentMethod)}`
    : methodKept
      ? ` · ${keptText}`
      : '';
  showToast(`Đã cập nhật khoản chi ${amount}${spread}${via}`, undo, applyMethod?.(undo));
}

/**
 * "Đổi sang Thẻ": set a booking-linked entry's method to the booking's — only while the
 * entry is still that booking's and still holds the method the toast named, so a change
 * made meanwhile is never overwritten. Confirms with "Hoàn tác".
 */
function methodSwitch(
  update: (fn: (t: Trip) => Trip) => void,
  expenseId: string,
  bookingId: string,
  from: Expense['paymentMethod'],
  to: Expense['paymentMethod'],
  /** The booking edit's own undo, on the toast this action replaces: its follow-up toast
   *  keeps it, after putting the method back — never lost by tapping "Đổi sang" (review
   *  phase-9). Returns false when it refused (the booking was edited again). */
  withUndo?: () => boolean,
) {
  return {
    label: `Đổi sang ${paymentMethodLabel(to)}`,
    keep: true,
    onClick: () => {
      const out = { done: false };
      update((t) => {
        const e = t.expenses.find((x) => x.id === expenseId);
        if (!e || e.bookingId !== bookingId || e.paymentMethod !== from) return t;
        out.done = true;
        return updateExpense(t, expenseId, { paymentMethod: to });
      });
      if (!out.done) {
        showToast('Không đổi được — khoản chi đã thay đổi');
        return;
      }
      // Its "Hoàn tác" also undoes the booking edit (withUndo): the toast says so, or a tap
      // meant for the method alone would silently put the price back too (PR #96 review).
      const what = `Đã đổi khoản chi sang ${paymentMethodLabel(to)}`;
      // Same guard as the switch itself: still linked to this booking (review phase-9).
      const switched = (t: Trip) =>
        t.expenses.some(
          (e) => e.id === expenseId && e.bookingId === bookingId && e.paymentMethod === to,
        );
      showToast(withUndo ? `${what} · Hoàn tác trả lại cả lần sửa đặt chỗ` : what, () => {
        // All or nothing (PR #96 review): the entry changed meanwhile → nothing is undone; the
        // booking edit refused (edited again) → the method goes back to the switch too.
        // The method first: the booking undo then sees the hand-set one and keeps it — undone
        // first, it would move the entry off `to` to the booking's old method (PR #96 review).
        const ok = { now: false };
        update((t) => {
          ok.now = switched(t);
          return ok.now ? updateExpense(t, expenseId, { paymentMethod: from }) : t;
        });
        if (!ok.now) {
          showToast('Không hoàn tác được — khoản chi đã thay đổi');
          return;
        }
        if (withUndo && !withUndo())
          // It refused and said why: the switch stays as it was.
          update((t) =>
            t.expenses.some(
              (e) => e.id === expenseId && e.bookingId === bookingId && e.paymentMethod === from,
            )
              ? updateExpense(t, expenseId, { paymentMethod: to })
              : t,
          );
      });
    },
  };
}
