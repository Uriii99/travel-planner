import { APP_VERSION } from '../lib/version';
import { Z } from '../lib/z';

/**
 * Tiny version in the bottom-right corner after login — desktop only. On phones that
 * corner belongs to the "+ Chi tiêu" FAB right above the bottom tab bar (and the Hành lý
 * add bar), so there is no free spot; phones read the version in the account menu.
 * On desktop it sits in the strip under the FAB (FAB starts at bottom-6). At 1024–1280 px
 * the Lịch trình map panel reaches past the bottom edge until scrolled, so the stamp may
 * float over the map canvas (never its controls or attribution): the paper chip keeps it
 * legible, pointer-events-none keeps the map draggable. Decorative
 * duplicate of the menu line → hidden from screen readers, never catches clicks.
 */
export function VersionStamp() {
  return (
    <span
      aria-hidden="true"
      data-testid="version-stamp"
      style={{ zIndex: Z.versionStamp }}
      className="pointer-events-none fixed right-3 bottom-1 hidden rounded bg-paper/80 px-1 py-0.5 text-[10px] leading-none text-slate-400 select-none lg:block"
    >
      {APP_VERSION}
    </span>
  );
}
