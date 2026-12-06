import { useRef, useState } from 'react';
import { ConfirmDialog } from './Dialog';

/** Trim + collapse inner whitespace + case-fold: "Áo  khoác " and "áo khoác" are one name. */
export const normName = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Soft-duplicate guard shared by the quick-add forms (owner decision, review round 5):
 * an exact-name repeat in a packing list, a same-day itinerary or the booking list is
 * almost always a slip of the finger, so the add pauses on a confirm instead of silently
 * stacking twins. Expenses are EXEMPT — same-amount same-note repeats are legitimate
 * daily life (the morning coffee). Cancelling keeps the form open so the name can be
 * edited; confirming proceeds with the add. The confirm uses tone="primary" — adding is
 * not a destructive action (skill: reserve red for irreversible).
 */
export function useDuplicateConfirm() {
  const [pending, setPending] = useState<{
    name: string;
    proceed: () => void;
    onCancel?: () => void;
  } | null>(null);
  // ConfirmDialog's confirm button calls onConfirm() then onClose() — remember the
  // confirm so that onClose does not also run onCancel (review UI-6 round 4).
  const confirmed = useRef(false);
  /** Run `proceed` at once — or, when `duplicate`, only after the user confirms. `onCancel`
   *  fires on Hủy: the user said "I don't want this" — forms clear the would-be name so
   *  nobody has to delete the stale text by hand (owner feedback, review round 5). */
  const guard = (duplicate: boolean, name: string, proceed: () => void, onCancel?: () => void) => {
    if (!duplicate) {
      proceed();
      return;
    }
    setPending({ name, proceed, onCancel });
  };
  const dialog = pending ? (
    <ConfirmDialog
      open
      tone="primary"
      title="Đã có món trùng tên"
      message={<>“{pending.name}” đã có trong danh sách. Bạn vẫn muốn thêm nữa không?</>}
      confirmLabel="Thêm nữa"
      onConfirm={() => {
        confirmed.current = true;
        pending.proceed();
      }}
      onClose={() => {
        const cancel = confirmed.current ? undefined : pending.onCancel;
        confirmed.current = false;
        setPending(null);
        cancel?.();
      }}
    />
  ) : null;
  return { guard, dialog };
}
