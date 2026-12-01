/**
 * Fix #23 layer 2 — a code chunk failed to load (Vite's `vite:preloadError`: a lazy
 * import or its preload 404s, usually because a deploy removed the old hashed file).
 * Recovery: hard-reload exactly ONCE per tab session. A flag in sessionStorage is set
 * BEFORE reloading and cleared only after the app has run stably (see markBootOk), so a
 * reload that fails the same way does not reload again — the user gets a message instead
 * of a reload loop. If a new service worker is waiting it is activated first, so the
 * reload lands on the new shell instead of the same stale one.
 */
export const RELOAD_FLAG = 'travel-planner:chunk-reload';

/** The app ran this long without a chunk failure → the flag is cleared (markBootOk). Long
 *  enough to cover lazy chunks loaded right after start (the map on desktop), so a chunk
 *  that is broken for good cannot cause a reload every few seconds. */
export const STABLE_MS = 15_000;

export type RecoverDeps = {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  online: () => boolean;
  reload: () => void;
  /** Activate a waiting service worker, resolving once it controls the page (or gives up). */
  activateWaiting: () => Promise<void>;
};

export type RecoverResult = 'reloading' | 'gave-up' | 'offline';

let recovering = false;
/** True between "we decided to reload" and the reload itself (UI shows "Đang tải lại…"). */
export const isRecovering = () => recovering;

export async function recoverFromChunkError(
  deps: RecoverDeps = defaultDeps(),
): Promise<RecoverResult> {
  // Offline a reload cannot fetch anything newer — it would only blank the page.
  if (!deps.online()) return 'offline';
  if (deps.storage.getItem(RELOAD_FLAG)) return 'gave-up';
  if (recovering) return 'reloading';
  recovering = true;
  deps.storage.setItem(RELOAD_FLAG, String(Date.now()));
  await deps.activateWaiting();
  deps.reload();
  return 'reloading';
}

/** The app ran without a chunk failure: a later failure may reload once again. */
export function markBootOk(storage: RecoverDeps['storage'] = safeSession()): void {
  storage.removeItem(RELOAD_FLAG);
}

/** Errors browsers raise for a module chunk that could not be fetched. */
export function isChunkError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /dynamically imported module|Importing a module script failed|Unable to preload|ChunkLoadError|Loading (CSS )?chunk/i.test(
    msg,
  );
}

const memory = new Map<string, string>();
/** sessionStorage, or an in-memory fallback (private mode can throw on access). */
function safeSession(): RecoverDeps['storage'] {
  try {
    const s = window.sessionStorage;
    s.getItem(RELOAD_FLAG);
    return s;
  } catch {
    return {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => void memory.set(k, v),
      removeItem: (k) => void memory.delete(k),
    };
  }
}

function defaultDeps(): RecoverDeps {
  return {
    storage: safeSession(),
    online: () => navigator.onLine,
    reload: () => window.location.reload(),
    activateWaiting: async () => {
      const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
      const waiting = reg?.waiting;
      if (!waiting) return;
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
        setTimeout(done, 3000); // never hang the recovery on a stuck worker
        waiting.postMessage({ type: 'SKIP_WAITING' });
      });
    },
  };
}
