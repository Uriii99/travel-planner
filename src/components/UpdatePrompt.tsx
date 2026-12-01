import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { reloadPage } from '../lib/reload';
import { Z } from '../lib/z';
import { Button } from './Button';

/** How often a long-open PWA asks the server for a newer sw.js (browsers alone check
 *  only on navigation / every 24 h). One small request, skipped offline. */
const CHECK_EVERY_MS = 60 * 60 * 1000;
/** "Tải lại" normally reloads when the new worker takes control. If that never happens
 *  (another tab already activated it, or the browser dropped the waiting worker), reload
 *  anyway after this long instead of spinning forever (review PR #23). */
const RELOAD_FALLBACK_MS = 5000;

// One hourly check per page, even if registration runs twice (StrictMode in dev).
let checkTimer: ReturnType<typeof setInterval> | undefined;

/**
 * "Có bản mới" bar (issue #23). The service worker is registered in PROMPT mode: a new
 * version installs in the background and WAITS — the running tab keeps the old precache,
 * so nothing it references disappears mid-session and it keeps working offline. Only when
 * the user taps "Tải lại" does the new worker take over (SKIP_WAITING) and the page
 * reloads onto the new shell. "Để sau" hides the bar for this session; the waiting worker
 * also takes over by itself once every tab of the app is closed. Shown only on
 * `needRefresh` — never for the first install ("offline ready" stays silent).
 */
export function UpdatePrompt() {
  const [reloading, setReloading] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration || checkTimer) return;
      checkTimer = setInterval(() => {
        if (navigator.onLine) void registration.update().catch(() => {});
      }, CHECK_EVERY_MS);
    },
  });

  if (!needRefresh) return null;
  return (
    <div
      role="status"
      aria-label="Có bản mới"
      style={{ zIndex: Z.updatePrompt }}
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto flex max-w-md items-center gap-2 rounded-xl border border-brand-200 bg-white px-3 py-2 shadow-lg lg:bottom-6"
    >
      <RefreshCw size={18} className="shrink-0 text-brand-600" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm font-medium text-slate-800">Có bản mới.</p>
      <Button variant="ghost" className="min-h-11 px-3" onClick={() => setNeedRefresh(false)}>
        Để sau
      </Button>
      <Button
        className="min-h-11 px-3"
        loading={reloading}
        onClick={() => {
          setReloading(true);
          // Activates the waiting worker; the page reloads when it takes control.
          void updateServiceWorker(true);
          setTimeout(reloadPage, RELOAD_FALLBACK_MS);
        }}
      >
        Tải lại
      </Button>
    </div>
  );
}
