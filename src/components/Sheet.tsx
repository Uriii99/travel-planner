import { useRef, type ReactNode } from 'react';
import { Dialog } from './Dialog';

/** Pull further than this (px) and let go → close. Shorter pulls spring back. */
const CLOSE_DISTANCE = 80;

/**
 * Bottom sheet (spec §2.3): the app's Dialog — already docked at the bottom on phones —
 * plus a drag handle. Pull the handle down to close; the ✕ in the title row stays as the
 * equivalent button (spec §1.2 rule 1: no gesture-only actions). Only the handle starts a
 * drag, so scrolling the sheet's content is never hijacked. The pull offset is set through
 * the CSSOM (`el.style`), which the CSP allows — no inline style attribute.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  size = 'sm:max-w-md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: string;
}) {
  const drag = useRef<{ startY: number; dy: number; el: HTMLDialogElement } | null>(null);

  const reset = (el: HTMLDialogElement) => {
    el.style.transform = '';
    el.style.transition = '';
  };

  const handle = (
    <div
      data-testid="sheet-handle"
      aria-hidden="true"
      className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center"
      onPointerDown={(e) => {
        const el = e.currentTarget.closest('dialog');
        if (!el) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        el.style.transition = 'none';
        drag.current = { startY: e.clientY, dy: 0, el };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        d.dy = Math.max(0, e.clientY - d.startY); // only downwards
        d.el.style.transform = `translateY(${d.dy}px)`;
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        reset(d.el);
        if (d.dy > CLOSE_DISTANCE) onClose();
      }}
      onPointerCancel={() => {
        const d = drag.current;
        drag.current = null;
        if (d) reset(d.el);
      }}
    >
      <span className="h-1.5 w-10 rounded-full bg-slate-300" />
    </div>
  );

  return (
    <Dialog open={open} onClose={onClose} title={title} size={size} top={handle}>
      {children}
    </Dialog>
  );
}
