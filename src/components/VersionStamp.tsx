import { APP_VERSION } from '../lib/version';
import { Z } from '../lib/z';

/**
 * Tiny version in the bottom-LEFT corner after login — desktop only, so "is this tab the
 * new deploy yet?" is answered at a glance. Not bottom-right: that corner holds the
 * "+ Chi tiêu" FAB, and at 1024–1280 px the Lịch trình map panel reaches it too (owner's
 * pick after comparing screenshots). On phones the bottom edge is the tab bar / FAB /
 * Hành lý add bar, so phones read the version in the account menu. The paper chip keeps it
 * legible when list content scrolls under it. Decorative duplicate of the menu line →
 * hidden from screen readers, never catches clicks.
 */
export function VersionStamp() {
  return (
    <span
      aria-hidden="true"
      data-testid="version-stamp"
      style={{ zIndex: Z.versionStamp }}
      className="pointer-events-none fixed bottom-1 left-3 hidden rounded bg-paper/80 px-1 py-0.5 text-caption leading-none text-slate-500 select-none lg:block"
    >
      {APP_VERSION}
    </span>
  );
}
