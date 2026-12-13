import { FEEDBACK_MAX_ERRORS, type FeedbackTech } from '../types/feedbackSchema';
import { isStandalone } from './standalone';
import { matchRoute } from './router';
import { localDataWiped, storageKey } from './userKey';
import { APP_BUILD } from './version';

/**
 * Issue #99, "Góp ý / Báo lỗi": what a report may carry besides the user's own words.
 * Nothing here reads trip content — names, places, expenses and booking codes stay home.
 * Error messages may quote data (JSON.parse quotes its input), so quoted text is blanked.
 */

const recent: string[] = [];

/** A stack frame: Chrome "at fn (file:1:2)", Firefox/Safari "fn@file:1:2" — never Chrome's
 *  "Name: message" header, even when the message holds an "@". */
const FRAME = /^at |^[^\s@]*@\S+:\d+/;

/** Blank quoted text, from the first quote to the last (a quoted snippet may hold quotes).
 *  A single quote opens only after a space or punctuation — the apostrophe in "Couldn't" is
 *  not one — and '…' stays when it is a plain identifier (Chrome's "reading 'foo'" names
 *  code, not data). */
const redact = (msg: string): string =>
  msg
    .replace(/"[\s\S]*"/, '"…"')
    .replace(/`[\s\S]*`/, '`…`')
    .replace(/(^|[\s(:,=[{])'([\s\S]*)'/, (q, pre: string, inner: string) =>
      /^[A-Za-z_$][\w$]*$/.test(inner) ? q : `${pre}'…'`,
    );

/** A thrown non-Error: an object with a string message (a library's {code, message})
 *  keeps it and its name; anything else is just its text. */
function asError(err: unknown): Error {
  const o = err as { message?: unknown; name?: unknown } | null;
  if (typeof o === 'object' && o !== null && typeof o.message === 'string') {
    const e = new Error(o.message);
    if (typeof o.name === 'string' && o.name) e.name = o.name;
    return e;
  }
  return new Error(String(err));
}

/** "TypeError: x is undefined · at foo (bar.js:1:2)" — name, message and the first frame.
 *  Never throws: the error screen calls it, and nothing above that screen catches. */
export function errorLine(err: unknown): string {
  try {
    const e = err instanceof Error ? err : asError(err);
    const message = String(e.message);
    // A thrown string has no stack of its own: the one made here would point at this file.
    const stack = err instanceof Error ? String(e.stack ?? '') : '';
    // Chrome's stack starts with the whole (maybe multi-line) message — under the name the
    // error had when created, which a subclass may change later. When the message starts
    // on the first line, search after it, so a message line that looks like a frame is
    // never sent unredacted.
    const at = message ? stack.indexOf(message) : -1;
    const header = at >= 0 && !stack.slice(0, at).includes('\n');
    const frames = header ? stack.slice(at + message.length) : stack;
    const frame = frames
      .split('\n')
      .map((l) => l.trim())
      .find((l) => FRAME.test(l));
    const line = `${e.name}: ${redact(message)}${frame ? ` · ${frame}` : ''}`;
    return line.length > 300 ? `${line.slice(0, 299)}…` : line;
  } catch {
    return 'Lỗi không đọc được';
  }
}

// An open dialog re-renders when a new error lands, so what it shows and sends is current.
let errorsLogged = 0;
const errorListeners = new Set<() => void>();
export const subscribeErrors = (listen: () => void) => {
  errorListeners.add(listen);
  return () => {
    errorListeners.delete(listen);
  };
};
export const errorsLoggedCount = (): number => errorsLogged;

/** Keep the last FEEDBACK_MAX_ERRORS client errors, newest last. */
export function logError(err: unknown): void {
  recent.push(errorLine(err));
  if (recent.length > FEEDBACK_MAX_ERRORS) recent.splice(0, recent.length - FEEDBACK_MAX_ERRORS);
  errorsLogged += 1;
  errorListeners.forEach((listen) => listen());
}

export const recentErrors = (): string[] => [...recent];

/** Once at start-up: uncaught errors and rejected promises go into the recent list. */
export function captureErrors(): void {
  window.addEventListener('error', (e) => logError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => logError(e.reason));
}

/** Which screen, never which trip: "/", "/trip/…", or "(trang không tồn tại)" — a mistyped
 *  or old link is not echoed back. */
export function maskRoute(pathname: string): string {
  const route = matchRoute(pathname);
  if (route.name === 'trips') return '/';
  if (route.name === 'trip') return '/trip/…';
  return '(trang không tồn tại)';
}

/** `sync` is the status text the user reads; `screen` is the window (what the page can
 *  lay out in), `display` the physical screen. */
export function techInfo(sync: string, online: boolean, pendingUpdate: boolean): FeedbackTech {
  return {
    browser: navigator.userAgent.slice(0, 300),
    screen: `${window.innerWidth}×${window.innerHeight}`,
    display: `${screen.width}×${screen.height} · ${window.devicePixelRatio}×`,
    build: APP_BUILD,
    installed: isStandalone(),
    route: maskRoute(location.pathname).slice(0, 200),
    online,
    sync,
    pendingUpdate,
    errors: recentErrors(),
  };
}

/** The draft survives closing the dialog and going offline. Per account, like the trips:
 *  the next person on a shared browser never sees it; wiped with this account's data. */
export const FEEDBACK_DRAFT_KEY = storageKey('travel-planner:feedback-draft');

export type FeedbackDraft = { type: 'bug' | 'idea'; description: string };

export function readDraft(): FeedbackDraft | null {
  try {
    const raw = localStorage.getItem(FEEDBACK_DRAFT_KEY);
    const d = raw ? (JSON.parse(raw) as Partial<FeedbackDraft>) : null;
    if (!d || typeof d.description !== 'string') return null;
    return { type: d.type === 'idea' ? 'idea' : 'bug', description: d.description };
  } catch {
    return null;
  }
}

export function writeDraft(draft: FeedbackDraft | null): void {
  // "Thoát và xóa dữ liệu" in another tab: a dialog still open here must not write it back.
  if (localDataWiped()) return;
  try {
    if (draft && draft.description !== '')
      localStorage.setItem(FEEDBACK_DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(FEEDBACK_DRAFT_KEY);
  } catch {
    // Private mode: the draft just does not outlive the dialog.
  }
}
