/**
 * Test-only stand-in for vite-plugin-pwa's `virtual:pwa-register/react` (aliased in
 * vitest.config.ts — Vitest runs without the PWA plugin, so the virtual id would not
 * resolve). Tests override it with vi.mock; this default never reports an update.
 */
export function useRegisterSW() {
  const noop = () => {};
  return {
    needRefresh: [false, noop] as const,
    offlineReady: [false, noop] as const,
    updateServiceWorker: async () => {},
  };
}
