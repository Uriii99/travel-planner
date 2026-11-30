/**
 * jsdom gaps shared by component tests (ROADMAP backlog B2 — was copied per file):
 * - no window.matchMedia → useMediaQuery would throw;
 * - no HTMLDialogElement.showModal/close → <Dialog> would throw on open.
 * Call from a beforeEach (or top level) of a `// @vitest-environment jsdom` test file.
 */

/** Report every media query as `matches` (false = phone layout: no `lg`, map not loaded). */
export function stubMatchMedia(matches = false): void {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

/** Minimal <dialog> modal API: toggles the `open` attribute like the real thing. */
export function stubDialog(): void {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
}
