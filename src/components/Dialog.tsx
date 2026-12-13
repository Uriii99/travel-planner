import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { btnDanger, btnPrimary, btnSecondary } from './ui';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Tailwind max-width class for desktop, e.g. "sm:max-w-md". */
  size?: string;
  /** Rendered above the title row — the Sheet's drag handle (UI-4). */
  top?: ReactNode;
};

/**
 * Native <dialog> shown as a modal: focus trap, Esc and top-layer for free.
 * Bottom sheet on phones, centred card from `sm` up.
 */
export function Dialog({ open, onClose, title, children, size = 'sm:max-w-md', top }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOnBackdrop = useRef(false);
  // What had focus before showModal — the native close() hands focus back there, but most
  // dialogs are UNMOUNTED while open (parent state flips), which skips that; see below.
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      // React's autoFocus fires while the <dialog> is still closed (not focusable yet);
      // fields that must get the keyboard first mark themselves data-autofocus (UI-3).
      el.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && el.open) {
      el.close();
      // close() has already handed focus back; a dialog that stays mounted while closed
      // must not pull focus to this old opener later, when it unmounts (review PR #55).
      opener.current = null;
    }
  }, [open]);

  // Unmounted while still open (quick-add forms, the duplicate confirm): do what close()
  // would — focus back to the opener (e.g. the speed dial's +) when focus was lost with the
  // dialog and the opener is still on the page (review UI-6 round 8). Runs after the DOM
  // removal, so the page is no longer inert; a later deferred focus (a form's own field)
  // still wins.
  useEffect(
    () => () => {
      const back = opener.current;
      const active = document.activeElement;
      const lost = !active || active === document.body || !active.isConnected;
      if (lost && back?.isConnected) back.focus({ preventScroll: true });
    },
    [],
  );

  return (
    <dialog
      aria-labelledby={titleId}
      ref={ref}
      // React propagates close/cancel from a nested <dialog> (e.g. a confirm inside this
      // one) up the component tree, so only react to events of this element itself.
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      // Close on a backdrop click, but not when a text selection merely ends there.
      onPointerDown={(e) => {
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedOnBackdrop.current) onClose();
        pressedOnBackdrop.current = false;
      }}
      className={`m-0 mt-auto max-h-[92dvh] w-full max-w-full overflow-hidden rounded-t-card bg-white p-0 text-slate-800 shadow-xl backdrop:bg-black/40 sm:m-auto sm:rounded-card ${size}`}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          {top}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
            <h2 id={titleId} className="text-title font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-chip p-1.5 text-slate-500 hover:bg-slate-100 max-lg:min-h-11 max-lg:min-w-11"
              aria-label="Đóng"
            >
              <X size={18} />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

type ConfirmProps = {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  /** danger (default) = irreversible/destructive; primary = a safe action that just
   *  needs a deliberate tap (UI-2, F20 — plain sign-out is not a red button). */
  tone?: 'danger' | 'primary';
  /** Fires only for the explicit "Hủy" button (not Escape / X / backdrop), before onClose. */
  onCancel?: () => void;
  /** Focus "Hủy" instead of the confirm button — for guards whose whole point is to stop a
   *  repeated Enter (duplicate-name confirm, review UI-6 round 5). */
  focusCancel?: boolean;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  tone = 'danger',
  onCancel,
  focusCancel = false,
}: ConfirmProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="sm:max-w-sm">
      <div className="text-sm text-slate-600">{message}</div>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          autoFocus={focusCancel}
          data-autofocus={focusCancel || undefined}
          onClick={() => {
            onCancel?.();
            onClose();
          }}
          className={btnSecondary}
        >
          Hủy
        </button>
        <button
          type="button"
          autoFocus={!focusCancel}
          data-autofocus={!focusCancel || undefined}
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={tone === 'danger' ? btnDanger : btnPrimary}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

export const labelCls = 'mb-1 block text-xs font-medium text-slate-500';
