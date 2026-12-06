import { Plus } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useMenuKeyboard } from '../lib/useMenuKeyboard';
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
 * a11y: the button is aria-expanded; items are menuitems in a menu with the app's shared
 * menu keyboard (useMenuKeyboard: focus on the first action, ArrowUp/Down/Home/End,
 * Escape back to +, Tab out of the dial closes it — never focus behind the scrim); the
 * scrim closes it too; the whole row (label + circle) is the click target, not just the
 * 46 px circle; the entrance animation disappears under prefers-reduced-motion.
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
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const close = useCallback(() => setOpen(false), []);
  // Hidden while open (a sync conflict arrived): reset, or the dial would come back OPEN
  // with its scrim once the conflict is resolved (review UI-6). Render-phase reset.
  if (hidden && open) setOpen(false);
  useMenuKeyboard({ open: open && !hidden, onClose: close, rootRef, triggerRef: fabRef });

  // A dismissed dial (scrim tap) leaves focus nowhere — hand it back to +. Only when focus
  // fell to <body>: Escape already refocuses + (the hook), Tab moved on on purpose, and a
  // chosen action parked it on + itself before opening its form (below).
  const wasOpen = useRef(false);
  useEffect(() => {
    const active = document.activeElement;
    if (wasOpen.current && !open && (!active || active === document.body)) fabRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  if (hidden) return null;

  const bottom = lifted
    ? // docked add bar (~4rem) sits above the nav on phones — ride above both. From lg up
      // the bar is sticky in the page flow, so the dial drops back to its usual corner.
      'bottom-[calc(9.5rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(8rem+env(safe-area-inset-bottom))] lg:bottom-6'
    : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-6';

  return (
    <>
      {open && (
        <div
          data-testid="dial-scrim"
          aria-hidden="true"
          // The shared menu hook closes on ANY pointerdown outside the dial — the scrim
          // included. Closing on pointerdown removed the scrim before the tap's click, so
          // the click landed on whatever lay under it (a tab, a card's Xóa) (review UI-6).
          // Keep pointerdown here and close on the scrim's own click instead.
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setOpen(false)}
          className="fixed inset-0 bg-brand-900/45"
          style={{ zIndex: Z.fabScrim }}
        />
      )}
      <div
        ref={rootRef}
        className={`fixed right-3 flex flex-col items-end gap-3 ${bottom}`}
        style={{ zIndex: Z.fab }}
      >
        {open && (
          // Low screens (landscape phone, esp. lifted on Hành lý): 4 rows + the + button
          // outgrow the viewport — cap the stack to the room above the button and scroll
          // inside it (arrow keys reveal items via the shared hook) (review UI-6). The cap
          // also subtracts the bottom safe area — the dial's own offset includes it.
          <div
            id={menuId}
            role="menu"
            aria-label="Thêm nhanh"
            className="flex flex-col items-end gap-2.5 max-lg:[@media(max-height:480px)]:max-h-[calc(100dvh-12rem-env(safe-area-inset-bottom))] max-lg:[@media(max-height:480px)]:overflow-y-auto max-lg:[@media(max-height:480px)]:p-1"
          >
            {actions.map((a, i) => (
              <button
                key={a.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  // Park focus on + BEFORE this item unmounts: a form opened next (native
                  // <dialog>) returns focus there on close, not to <body> (review UI-6).
                  // Every action opens a form dialog today, which then focuses its own
                  // field ([data-autofocus]); an action focusing something itself would
                  // still win, since it runs later.
                  fabRef.current?.focus({ preventScroll: true });
                  setOpen(false);
                  a.onSelect();
                }}
                // Staggered rise-in (items only exist while open), slowest for the
                // farthest item; ease-out; no motion under reduced-motion. Keyboard focus is
                // visible (arrow keys move it) — same ring as MENU_ITEM_CLS (review UI-6).
                style={{ transitionDelay: `${(actions.length - 1 - i) * 20}ms` }}
                className="group flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:ring-offset-2 motion-safe:transition-all motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0"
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
          aria-haspopup="menu"
          aria-controls={open ? menuId : undefined}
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
