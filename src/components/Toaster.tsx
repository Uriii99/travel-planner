import { X } from 'lucide-react';
import { useRef } from 'react';
import { Z } from '../lib/z';
import { dismissToast, useToast } from '../store/toast';

/** Clears the bottom tab bar and the + button on the trip screen. */
const TOAST_OVER_NAV = 'bottom-[calc(8.5rem+env(safe-area-inset-bottom))]';
/** Screens without the tab bar or the + button (#102): 12 px above the edge. */
const TOAST_AT_EDGE = 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))]';
/** Any screen while the update bar is up: its tallest case (3 lines at 360 px, ~90 px, 72 px from the edge) + 10 px. */
const TOAST_OVER_UPDATE_BAR = 'bottom-[calc(10.75rem+env(safe-area-inset-bottom))]';
/** At 320 px wide the bar wraps to 4 lines (~126 px, measured): lift the toast higher there. */
const TOAST_OVER_UPDATE_BAR_NARROW =
  '[@media(max-width:320px)]:bottom-[calc(13.5rem+env(safe-area-inset-bottom))]';
const TOAST_DESKTOP = 'lg:bottom-6';
/** Clears the Hành lý add bar (sticky bottom-0, ~62 px tall) with a 1.5 rem gap. */
const TOAST_RAISED_DESKTOP = 'lg:bottom-24';

/**
 * The single toast slot. Sits above the bottom nav + FAB on phones (the trip screen), or at
 * the bottom edge when `atEdge` (no nav there); bottom-centre on desktop; `role="status"`
 * so screen readers announce it.
 */
export function Toaster({ atEdge = false }: { atEdge?: boolean }) {
  const toast = useToast((s) => s.toast);
  const raised = useToast((s) => s.raised);
  const updateBar = useToast((s) => s.updateBar);
  const undoRef = useRef<HTMLButtonElement>(null);
  if (!toast) return null;
  // Two actions (e.g. "Sửa" + "Hoàn tác") go on their own row: on a 320 px phone three
  // shrink-0 items would leave the message a 9 px column (#80). One action keeps the layout.
  const two = Boolean(toast.action && toast.undo);
  const actionButton = toast.action && (
    <button
      type="button"
      onClick={(ev) => {
        const hadFocus = document.activeElement === ev.currentTarget;
        toast.action?.onClick();
        // Keep the toast — only Xem goes: "Hoàn tác" must survive the jump to the item
        // (that is exactly when the user may spot a wrong add). It still auto-hides on
        // its usual timer (review UI-6 round 8).
        if (useToast.getState().toast?.id === toast.id) {
          // The pressed button goes away: if it held focus, hand it to "Hoàn tác" (still
          // mounted) before a dialog the action opens records its opener — or closing that
          // dialog drops focus on <body> (review PR #82).
          useToast.setState({ toast: { ...toast, action: undefined } });
          if (hadFocus) undoRef.current?.focus({ preventScroll: true });
        }
      }}
      className="min-h-11 shrink-0 rounded-chip px-2 py-1 font-semibold text-brand-200 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-200"
    >
      {toast.action.label}
    </button>
  );
  const undoButton = toast.undo && (
    <button
      ref={undoRef}
      type="button"
      onClick={() => {
        toast.undo?.();
        dismissToast(toast.id);
      }}
      className="min-h-11 shrink-0 rounded-chip px-2 py-1 font-semibold text-brand-200 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-200"
    >
      Hoàn tác
    </button>
  );
  const closeButton = (
    <button
      type="button"
      aria-label="Đóng thông báo"
      onClick={() => dismissToast(toast.id)}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-chip p-1 text-brand-200 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-200"
    >
      <X size={16} />
    </button>
  );
  return (
    <div
      role="status"
      data-raised={raised || undefined}
      style={{ zIndex: Z.toast }}
      className={`fixed inset-x-3 ${updateBar ? `${TOAST_OVER_UPDATE_BAR} ${TOAST_OVER_UPDATE_BAR_NARROW}` : atEdge ? TOAST_AT_EDGE : TOAST_OVER_NAV} mx-auto flex max-w-md items-center gap-3 rounded-card bg-brand-800 px-4 py-3 text-sm text-white shadow-lg ${
        // Desktop: above Hành lý's sticky add bar (~62 px) instead of covering it (B8), and
        // above the update bar, which sits at the same desktop spot.
        raised || updateBar ? TOAST_RAISED_DESKTOP : TOAST_DESKTOP
      } ${two ? 'flex-wrap' : ''}`}
    >
      <span className="min-w-0 flex-1">{toast.message}</span>
      {/* Two actions: ✕ sits beside the message on row 1, so it comes right after it in
          the DOM too — Tab and screen-reader order follow what is seen (WCAG 2.4.3). */}
      {two && closeButton}
      <div className={two ? 'flex min-h-10 w-full justify-end gap-1' : 'contents'}>
        {actionButton}
        {undoButton}
      </div>
      {!two && closeButton}
    </div>
  );
}
