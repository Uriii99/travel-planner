/**
 * Per-user local-storage namespacing. The user id is cached in localStorage (not sensitive —
 * just an opaque id) so the right IndexedDB keys are known synchronously at page load,
 * before the /api/auth/me roundtrip finishes. Auth transitions (login/logout) reload the
 * page, so the namespace in use always belongs to the signed-in user — two accounts on one
 * browser can never see or overwrite each other's local data.
 */
export const UID_KEY = 'travel-planner:uid';
const UNAME_KEY = 'travel-planner:uname';

export function cachedUserId(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(UID_KEY);
  } catch {
    return null;
  }
}

export function cachedUsername(): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(UNAME_KEY);
  } catch {
    return null;
  }
}

export function setCachedUser(id: string, username: string): void {
  try {
    localStorage.setItem(UID_KEY, id);
    localStorage.setItem(UNAME_KEY, username);
  } catch {
    // Private mode: namespacing degrades to 'anon', isolation still holds within the session.
  }
}

/** Drop both keys (logout) so the next sign-in on a shared browser starts clean. */
export function clearCachedUser(): void {
  try {
    localStorage.removeItem(UID_KEY);
    localStorage.removeItem(UNAME_KEY);
  } catch {
    // ignore
  }
}

/** Storage key for this page-load's user (or 'anon' before the first login). */
export function storageKey(base: string): string {
  return `${base}:${cachedUserId() ?? 'anon'}`;
}
