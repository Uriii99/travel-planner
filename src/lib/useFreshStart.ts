import { useEffect } from 'react';
import { useTrips } from '../store/trips';
import { freshStartPath, LAST_ACTIVE_KEY } from './freshStart';
import { matchRoute, navigate } from './router';
import { storageKey } from './userKey';

function readLastActive(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeLastActive(key: string): void {
  try {
    localStorage.setItem(key, String(Date.now()));
  } catch {
    // Private mode: no fresh start, nothing else breaks.
  }
}

/**
 * Text typed but not saved in a field that is NOT in a dialog (e.g. Hành lý's docked add
 * bar): coming back to the app keeps the focus there — never navigate it away (review PR #29).
 */
function typingSomething(): boolean {
  const el = document.activeElement;
  return (
    (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.trim() !== ''
  );
}

/**
 * S3: after a long absence, land on the page that makes sense now (lib/freshStart.ts).
 * Runs at start-up (a reload) and whenever the app comes back to the foreground — on
 * phones the PWA is usually resumed from the background, not reloaded. The last-active
 * time is written when the app is hidden or closed; at start-up the OLD value is read
 * before it is overwritten. Coming back with a dialog open or half-typed text: stay —
 * never lose a draft.
 */
export function useFreshStart(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const key = storageKey(LAST_ACTIVE_KEY);
    const apply = () => {
      const path = freshStartPath(
        readLastActive(key),
        new Date(),
        matchRoute(location.pathname),
        useTrips.getState().trips,
      );
      if (path) navigate(path, { replace: true });
    };
    const leave = () => writeLastActive(key);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        leave();
        return;
      }
      if (!document.querySelector('dialog[open]') && !typingSomething()) apply();
      writeLastActive(key);
    };

    apply(); // start-up: read the previous visit first…
    writeLastActive(key); // …then mark this one
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', leave);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', leave);
    };
  }, [active]);
}
