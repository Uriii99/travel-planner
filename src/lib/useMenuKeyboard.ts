import { useEffect, type RefObject } from 'react';

/**
 * Shared keyboard/focus behavior for every popover menu in the app (GĐ 8 UI-3, decision
 * 1d — the markup stays with each menu, the BEHAVIOR lives here once):
 *
 *  - opening moves focus to the first non-disabled menuitem (keyboard users land on an
 *    actionable row — review UI-2 debt: arrows used to reach the disabled "Thoát" item
 *    while offline and got stuck there);
 *  - ArrowDown/ArrowUp cycle through items SKIPPING disabled ones, Home/End jump; from
 *    outside the items (focus back on the trigger) ArrowDown = first, ArrowUp = last;
 *  - Space activates a link menuitem (<a role="menuitem">) like a button item — native
 *    anchors only react to Enter;
 *  - Escape closes and hands focus back to the trigger;
 *  - pointer-down outside closes (mouse/touch parity);
 *  - Tab/Shift+Tab (or any focus move) out of the menu closes it, so an open popover is
 *    never left floating over content the keyboard user has moved on to;
 *  - all listeners are removed on close/unmount.
 *
 * The menu items must carry role="menuitem" inside rootRef. The hook deliberately does
 * NOT render anything — each menu keeps its own markup/styling.
 */
export function useMenuKeyboard({
  open,
  onClose,
  rootRef,
  triggerRef,
}: {
  open: boolean;
  onClose: () => void;
  rootRef: RefObject<HTMLElement | null>;
  triggerRef: RefObject<HTMLElement | null>;
}) {
  useEffect(() => {
    if (!open) return;
    const items = () =>
      Array.from(
        rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ??
          [],
      );
    // Focus the first actionable item so keyboard/screen-reader users start inside the menu.
    // preventScroll: a focus-induced page scroll would reach scroll-to-close listeners
    // (ActivityCard) and shut the menu the instant it opened; menus place themselves so
    // they fit the viewport instead.
    items()[0]?.focus({ preventScroll: true });

    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        // The trigger is outside the menu and survives the close, so a synchronous focus
        // is safe here (unlike the confirm-dialog case that needed a deferred focus).
        triggerRef.current?.focus();
        return;
      }
      const active = document.activeElement;
      if (
        e.key === ' ' &&
        active instanceof HTMLAnchorElement &&
        active.getAttribute('role') === 'menuitem' &&
        rootRef.current?.contains(active)
      ) {
        e.preventDefault(); // no page scroll
        active.click();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End')
        return;
      const list = items();
      if (list.length === 0) return;
      e.preventDefault();
      const index = list.indexOf(active as HTMLButtonElement);
      // index -1 = focus is on the trigger (Shift+Tab out of the first item keeps the menu
      // open): ArrowUp must reach the LAST item, not wrap from -1 to the one before it.
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? list.length - 1
            : e.key === 'ArrowDown'
              ? (index + 1) % list.length
              : index === -1
                ? list.length - 1
                : (index - 1 + list.length) % list.length;
      const target = list[next];
      if (!target) return;
      // Never let the browser scroll the PAGE to the item (scroll-to-close listeners would
      // shut the menu); reveal it inside the menu's own scroll box instead.
      target.focus({ preventScroll: true });
      revealInMenu(target, rootRef.current);
    };
    // relatedTarget is null when focus leaves the document (window switch) or lands on a
    // non-focusable spot — the pointer-down handler covers clicks, and a window switch
    // should not close the menu, so only an element outside the root counts.
    const onFocusOut = (e: FocusEvent) => {
      const to = e.relatedTarget;
      if (to instanceof Node && !rootRef.current?.contains(to)) onClose();
    };
    const root = rootRef.current;
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    root?.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      root?.removeEventListener('focusout', onFocusOut);
    };
  }, [open, onClose, rootRef, triggerRef]);
}

/** Scroll `item` into view inside the nearest scrollable box between it and `root` —
 *  never the page (scrollIntoView would move every ancestor, the window included). */
function revealInMenu(item: HTMLElement, root: HTMLElement | null) {
  for (let box = item.parentElement; box && box !== root; box = box.parentElement) {
    if (box.scrollHeight <= box.clientHeight) continue;
    const ir = item.getBoundingClientRect();
    const br = box.getBoundingClientRect();
    if (ir.top < br.top) box.scrollTop -= br.top - ir.top;
    else if (ir.bottom > br.bottom) box.scrollTop += ir.bottom - br.bottom;
    return;
  }
}

/** Room a full menu needs: 5 rows × 44 px + padding. */
export const MENU_ROOM = 240;

/** Static max-height steps (Tailwind must see the class names) — px value → class. */
const MAX_H: readonly (readonly [number, string])[] = [
  [320, 'max-h-80'],
  [256, 'max-h-64'],
  [208, 'max-h-52'],
  [160, 'max-h-40'],
  [128, 'max-h-32'],
];

export type MenuPlacement = { up: boolean; maxH: string };

/**
 * Where a menu about to open from `trigger` goes, measured at open time (from the click
 * handler): downwards unless the room below — minus what fixed chrome covers there
 * (`insets`: sticky header on top, bottom nav / FAB below) — cannot hold MENU_ROOM and
 * there is more room above. `maxH` caps the menu to the room on the chosen side so every
 * item is reachable by scrolling INSIDE the menu: on a low screen (landscape phone)
 * neither side may hold it, and a page scroll would close the menu.
 */
export function menuPlacement(
  trigger: HTMLElement | null,
  insets: { top: number; bottom: number } = { top: 0, bottom: 0 },
): MenuPlacement {
  if (!trigger) return { up: false, maxH: 'max-h-80' };
  const r = trigger.getBoundingClientRect();
  const GAP = 8;
  const below = window.innerHeight - r.bottom - insets.bottom - GAP;
  const above = r.top - insets.top - GAP;
  const up = below < MENU_ROOM && above > below;
  const room = up ? above : below;
  // Below the last step: two rows visible, the rest scrolls inside the menu.
  const maxH = MAX_H.find(([px]) => px <= room)?.[1] ?? 'max-h-24';
  return { up, maxH };
}
