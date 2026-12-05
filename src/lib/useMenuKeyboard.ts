import { useEffect, type RefObject } from 'react';

/**
 * Shared keyboard/focus behavior for every popover menu in the app (GĐ 8 UI-3, decision
 * 1d — the markup stays with each menu, the BEHAVIOR lives here once):
 *
 *  - opening moves focus to the first non-disabled menuitem (keyboard users land on an
 *    actionable row — review UI-2 debt: arrows used to reach the disabled "Thoát" item
 *    while offline and got stuck there);
 *  - ArrowDown/ArrowUp cycle through items SKIPPING disabled ones, Home/End jump;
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
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End')
        return;
      const list = items();
      if (list.length === 0) return;
      e.preventDefault();
      const index = list.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? list.length - 1
            : e.key === 'ArrowDown'
              ? (index + 1) % list.length
              : (index - 1 + list.length) % list.length;
      list[next]?.focus();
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
