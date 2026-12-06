import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Z } from '../lib/z';
import type { LucideIcon } from 'lucide-react';

export type SpeedDialAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** One of the restrained tint classes in index.css (dial-activity/-expense/-booking/-item). */
  tint: string;
  onSelect: () => void;
};

/**
 * Speed dial (owner-approved mockup `mockup/speeddial.html`): ONE circular + button at the
 * bottom-right of every trip tab — no more per-tab FAB labels. Opens a staggered stack of
 * labelled mini actions over a teal scrim; + rotates into ×. Colour is restrained on
 * purpose (ui-ux-pro-max): pale tint + deep same-hue icon — the app's chip recipe — while
 * the saturated accent stays on the main button alone; labels carry the meaning.
 *
 * a11y: the button is aria-expanded; items are menuitems in a menu; Escape / scrim close
 * it; focus moves to the first action on open and back to the button on close; the whole
 * row (label + circle) is the click target, not just the 46 px circle; the entrance
 * animation disappears under prefers-reduced-motion (transition-none below).
 */
export function SpeedDial({
  actions,
  hidden,
  lifted,
}: {
  actions: SpeedDialAction[];
  /** Sync conflicts occupy the bottom edge — the dial must not sit on the resolution buttons. */
  hidden?: boolean;
  /** Hành lý has its own docked add bar — the dial rides above it instead of covering it. */
  lifted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Focus returns to the + button after closing — but ONLY when the dial was dismissed
  // (Escape / scrim / re-tap). A chosen action owns focus where it leads (the checklist
  // add field, a dialog) — stealing it back here would fight exactly that (found in test).
  const wasOpen = useRef(false);
  const acted = useRef(false);
  useEffect(() => {
    if (open) acted.current = false;
    if (wasOpen.current && !open && !acted.current) fabRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  if (hidden) return null;

  const bottom = lifted
    ? // docked add bar (~4rem) sits above the nav — ride above both
      'bottom-[calc(9.5rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(8rem+env(safe-area-inset-bottom))]'
    : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-6';

  return (
    <>
      {open && (
        <div
          data-testid="dial-scrim"
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 bg-brand-900/45"
          style={{ zIndex: Z.fabScrim }}
        />
      )}
      <div
        className={`fixed right-3 flex flex-col items-end gap-3 ${bottom}`}
        style={{ zIndex: Z.fab }}
      >
        {open && (
          <div role="menu" aria-label="Thêm nhanh" className="flex flex-col items-end gap-2.5">
            {actions.map((a, i) => (
              <button
                key={a.key}
                ref={i === 0 ? firstRef : undefined}
                type="button"
                role="menuitem"
                onClick={() => {
                  acted.current = true;
                  setOpen(false);
                  a.onSelect();
                }}
                // Staggered rise-in, slowest for the farthest item; ease-out per motion
                // guidance; killed entirely under reduced-motion.
                style={{ transitionDelay: open ? `${(actions.length - 1 - i) * 20}ms` : '0ms' }}
                className="motion-safe:animate-none group flex items-center gap-2.5 rounded-full outline-none motion-safe:transition-all motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0"
              >
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-slate-900 shadow-md">
                  {a.label}
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-11.5 w-11.5 items-center justify-center rounded-full border shadow-md transition-transform group-active:scale-92 max-lg:h-11 max-lg:w-11 ${a.tint}`}
                >
                  <a.icon size={20} />
                </span>
              </button>
            ))}
          </div>
        )}
        <button
          ref={fabRef}
          type="button"
          data-fab=""
          aria-expanded={open}
          aria-label="Thêm nhanh"
          onClick={() => setOpen((v) => !v)}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-400 text-brand-900 shadow-lg shadow-brand-900/25 outline-none transition-colors hover:bg-brand-500 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:bg-brand-500 max-lg:[@media(max-height:480px)]:h-10 max-lg:[@media(max-height:480px)]:w-10"
        >
          <Plus
            size={26}
            strokeWidth={2.4}
            className={`transition-transform duration-150 ease-out motion-reduce:transition-none ${open ? 'rotate-45' : ''}`}
          />
        </button>
      </div>
    </>
  );
}
