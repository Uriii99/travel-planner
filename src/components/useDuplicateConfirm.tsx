import { useState } from 'react';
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
  const [pending, setPending] = useState<{ name: string; proceed: () => void } | null>(null);
  /** Run `proceed` at once — or, when `duplicate`, only after the user confirms. */
  const guard = (duplicate: boolean, name: string, proceed: () => void) => {
    if (!duplicate) {
      proceed();
      return;
    }
    setPending({ name, proceed });
  };
  const dialog = pending ? (
    <ConfirmDialog
      open
      tone="primary"
      title="Đã có món trùng tên"
      message={<>“{pending.name}” đã có trong danh sách. Bạn vẫn muốn thêm nữa không?</>}
      confirmLabel="Thêm nữa"
      onConfirm={pending.proceed}
      onClose={() => setPending(null)}
    />
  ) : null;
  return { guard, dialog };
}
