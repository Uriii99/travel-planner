import { useState } from 'react';
import { ConfirmDialog } from './Dialog';

/** Trim + collapse inner whitespace + case-fold: "Áo  khoác " and "áo khoác" are one name.
 *  NFC first: Vietnamese diacritics from imports / other keyboards may arrive decomposed
 *  (NFD) and would otherwise never match what a phone keyboard types (review UI-6 round 8). */
export const normName = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Soft-duplicate guard shared by the quick-add forms (owner decision, review round 5):
 * an exact-name repeat in a packing list, a same-day itinerary or the booking list is
 * almost always a slip of the finger, so the add pauses on a confirm instead of silently
 * stacking twins. Expenses are EXEMPT here — same-amount same-note repeats are legitimate
 * daily life (the morning coffee); two hand-logged entries are still never compared, and
 * only a twin of an entry tied to an activity / booking / import asks first (issue #108,
 * lib/expenseDuplicate.ts). Cancelling keeps the form open so the name can be
 * edited; confirming proceeds with the add. The confirm uses tone="primary" — adding is
 * not a destructive action (skill: reserve red for irreversible).
 */
export function useDuplicateConfirm({
  noun = 'món',
  where = 'trong danh sách',
}: {
  /** What is being added — "món" (packing), "hoạt động", "đặt chỗ" (review UI-6 round 7). */
  noun?: string;
  /** Where the twin already is — "trong danh sách", "trong ngày này"… */
  where?: string;
} = {}) {
  const [pending, setPending] = useState<{
    name: string;
    proceed: () => void;
    onCancel?: () => void;
    /** What had focus when the confirm opened (the form's field or submit button). */
    returnTo: HTMLElement | null;
  } | null>(null);
  /** Run `proceed` at once — or, when `duplicate`, only after the user confirms. `onCancel`
   *  fires on Hủy only: the user said "I don't want this" — forms clear the would-be name
   *  so nobody has to delete the stale text by hand (owner feedback, review round 5).
   *  Escape / X / a backdrop tap just close the confirm and keep the text (review UI-6
   *  round 5), and "Thêm nữa" never runs it (round 4). */
  const guard = (duplicate: boolean, name: string, proceed: () => void, onCancel?: () => void) => {
    if (!duplicate) {
      proceed();
      return;
    }
    setPending({
      name,
      proceed,
      onCancel,
      returnTo: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    });
  };
  const dialog = pending ? (
    <ConfirmDialog
      open
      tone="primary"
      title={`Đã có ${noun} trùng tên`}
      message={
        <>
          “{pending.name}” đã có {where}. Bạn vẫn muốn thêm nữa không?
        </>
      }
      confirmLabel="Thêm nữa"
      // The guard exists to stop a slip — a second Enter must land on the safe choice.
      focusCancel
      onConfirm={pending.proceed}
      onCancel={pending.onCancel}
      onClose={() => {
        // Unmounting the still-open <dialog> (instead of close()) skips the browser's
        // focus return, leaving focus on <body> behind the form (Escape / X / backdrop).
        // Hand it back ourselves — unless proceed/onCancel already placed it (their
        // deferred focus runs first) or the form itself is gone (review UI-6 round 7).
        const back = pending.returnTo;
        setTimeout(() => {
          const lost = !document.activeElement || document.activeElement === document.body;
          if (lost && back?.isConnected) back.focus();
        }, 0);
        setPending(null);
      }}
    />
  ) : null;
  return { guard, dialog };
}
