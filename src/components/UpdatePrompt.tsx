import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { reloadPage } from '../lib/reload';
import { matchRoute, usePathname } from '../lib/router';
import { Z } from '../lib/z';
import { useSync } from '../store/sync';
import { useToast } from '../store/toast';
import { Button } from './Button';

/** How often a long-open PWA asks the server for a newer sw.js (browsers alone check
 *  only on navigation / every 24 h). One small request (mostly a 304), skipped offline. */
const CHECK_EVERY_MS = 30 * 60 * 1000;
/** Issue #41: a phone PWA resumed from the background has no navigation and its timers
 *  were frozen, so it never checked — the bar only showed after a logout's reload, on the
 *  login screen. Check again when the app comes back to the foreground or back online,
 *  at most once per this gap. */
const MIN_CHECK_GAP_MS = 5 * 60 * 1000;
/** A check that could not reach the server (#101) is retried once after this long. */
const RETRY_MS = 15_000;
/** "Tải lại" normally reloads when the new worker takes control. If that never happens
 *  (another tab already activated it, or the browser dropped the waiting worker), reload
 *  anyway after this long instead of spinning forever (review PR #23). */
const RELOAD_FALLBACK_MS = 5000;
/** "Cập nhật" waits this long for a new worker that is still installing (slow download),
 *  then says it is not ready instead of spinning forever (review PR #75). */
const INSTALL_WAIT_MS = 20_000;

// One set of checks per page, even if registration runs twice (StrictMode in dev).
let checkTimer: ReturnType<typeof setInterval> | undefined;
let lastCheck = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

/** Ask for a newer sw.js unless offline or checked within MIN_CHECK_GAP_MS. A check that
 *  fails to reach the server does not count and is retried once (#101). */
function checkForUpdate(registration: ServiceWorkerRegistration, force = false, isRetry = false) {
  if (!navigator.onLine) return;
  const now = Date.now();
  if (!force && now - lastCheck < MIN_CHECK_GAP_MS) return;
  lastCheck = now;
  void registration.update().catch(() => {
    lastCheck = 0;
    clearTimeout(retryTimer);
    if (!isRetry) retryTimer = setTimeout(() => checkForUpdate(registration, true, true), RETRY_MS);
  });
}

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
  // "Cập nhật" found no newer build ready: say so, and let the user try again later.
  const [notReady, setNotReady] = useState(false);
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined);
  /** The worker that served this page when it loaded: the build it is running. */
  const loadedWorker = useRef<ServiceWorker | null>(navigator.serviceWorker?.controller ?? null);
  const mustUpdate = useSync((s) => s.mustUpdate);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      registration.current = reg;
      if (!reg || checkTimer) return;
      // Registering came with a navigation, which already checked.
      lastCheck = navigator.onLine ? Date.now() : 0;
      checkTimer = setInterval(() => checkForUpdate(reg, true), CHECK_EVERY_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkForUpdate(reg);
      });
      window.addEventListener('online', () => checkForUpdate(reg));
    },
  });

  // On the trip screen the speed-dial + sits at the right edge (x 292–348 at 360 px): keep the
  // bar clear of it with a right margin of 84 px there.
  const onTrip = matchRoute(usePathname()).name === 'trip';
  const showing = needRefresh || mustUpdate;
  // Toasts at the bottom edge lift above this bar while it is up (they would cover it).
  useEffect(() => {
    useToast.setState({ updateBar: showing });
    return () => useToast.setState({ updateBar: false });
  }, [showing]);
  if (!needRefresh && !mustUpdate) return null;
  /** True once the update is under way (a reload follows); false when no newer build is
   *  ready — reloading then would load this same build from the service worker cache. */
  const refreshNow = async (): Promise<boolean> => {
    const reg = registration.current;
    // No service worker: nothing caches the old build, a plain reload fetches the new one.
    if (!reg) {
      reloadPage();
      return true;
    }
    await reg.update().catch(() => {});
    // update() resolves once the new sw.js is found, usually still installing. Reloading
    // then would land on the same old build again (review PR #75): wait until it is done.
    const installing = reg.installing;
    if (installing)
      await new Promise<void>((done) => {
        const finish = () => {
          clearTimeout(timer);
          installing.removeEventListener('statechange', check);
          done();
        };
        const check = () => {
          if (installing.state !== 'installing') finish();
        };
        const timer = setTimeout(finish, INSTALL_WAIT_MS);
        installing.addEventListener('statechange', check);
        check();
      });
    if (!reg.waiting) {
      // Another tab may already have switched the worker: this page still runs the old
      // build, and a plain reload loads the new one.
      const serving = navigator.serviceWorker?.controller;
      if (serving && serving !== loadedWorker.current) {
        reloadPage();
        return true;
      }
      return false;
    }
    void updateServiceWorker(true);
    return true;
  };
  return (
    <div
      role="status"
      aria-label={mustUpdate ? 'Cần cập nhật để đồng bộ' : 'Có bản mới'}
      style={{ zIndex: Z.updatePrompt }}
      className={`fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mx-auto flex max-w-md items-center gap-2 rounded-card border px-3 py-2 shadow-lg lg:bottom-6 ${onTrip ? 'right-[5.25rem] lg:right-3' : ''} ${mustUpdate ? 'border-amber-300 bg-amber-50' : 'border-brand-200 bg-white'}`}
    >
      <RefreshCw
        size={18}
        className={`shrink-0 ${mustUpdate ? 'text-amber-700' : 'text-brand-700'}`}
        aria-hidden="true"
      />
      {mustUpdate ? (
        <p className="min-w-0 flex-1 text-sm font-medium text-slate-800">
          Cần cập nhật để đồng bộ
          <span className="block text-xs font-normal text-slate-600">
            {notReady
              ? 'Chưa tải được bản mới — kiểm tra mạng rồi thử lại sau ít phút.'
              : 'Dữ liệu trên máy vẫn giữ, chưa gửi đi.'}
          </span>
        </p>
      ) : (
        <>
          <p className="min-w-0 flex-1 text-sm font-medium text-slate-800">Có bản mới.</p>
          <Button variant="ghost" className="min-h-11 px-3" onClick={() => setNeedRefresh(false)}>
            Để sau
          </Button>
        </>
      )}
      <Button
        className="min-h-11 px-3"
        loading={reloading}
        onClick={() => {
          setReloading(true);
          setNotReady(false);
          // The fallback reload starts once the new worker is asked to take over — not while
          // it is still installing, which would reload onto the old build (review PR #75).
          const fallback = () => setTimeout(reloadPage, RELOAD_FALLBACK_MS);
          if (needRefresh) {
            void updateServiceWorker(true);
            fallback();
          } else
            void refreshNow().then((started) => {
              if (started) return fallback();
              setReloading(false);
              setNotReady(true);
            });
        }}
      >
        {mustUpdate ? 'Cập nhật' : 'Tải lại'}
      </Button>
    </div>
  );
}
