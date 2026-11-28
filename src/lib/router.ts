import { useSyncExternalStore, type MouseEvent } from 'react';

export type Route = { name: 'trips' } | { name: 'trip'; id: string } | { name: 'notFound' };

export function matchRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { name: 'trips' };
  const trip = /^\/trip\/([^/]+)$/.exec(path);
  if (trip) {
    try {
      return { name: 'trip', id: decodeURIComponent(trip[1]!) };
    } catch {
      return { name: 'notFound' }; // malformed escape in a mistyped link
    }
  }
  return { name: 'notFound' };
}

export const tripPath = (id: string) => `/trip/${encodeURIComponent(id)}`;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

export function navigate(path: string, { replace = false } = {}) {
  if (path === location.pathname) return;
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  window.scrollTo(0, 0);
  notify();
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => location.pathname);
}

/** onClick for <a href> that navigates in-app but keeps ctrl/middle-click "open in new tab". */
export function linkClick(path: string) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(path);
  };
}
