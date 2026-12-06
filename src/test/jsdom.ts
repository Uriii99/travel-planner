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

/**
 * jsdom has no PointerEvent: testing-library then fires a plain Event and `clientY` is lost.
 * A MouseEvent subclass carries coordinates (+ pointerId) for drag gestures (UI-4 Sheet).
 */
export function stubPointerEvent(): void {
  if (typeof window.PointerEvent === 'function') return;
  class PointerEventStub extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
    }
  }
  window.PointerEvent = PointerEventStub as unknown as typeof PointerEvent;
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

/** jsdom never implements scrollIntoView — production reveal/scroll logic would throw.
 *  A no-op keeps tests focused on behavior; tests that care install their own spy. */
export function stubScrollIntoView(): void {
  Element.prototype.scrollIntoView ??= () => {};
}
