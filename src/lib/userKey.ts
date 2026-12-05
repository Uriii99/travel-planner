/**
 * Per-user local-storage namespacing. The user id is cached in localStorage (not sensitive —
 * just an opaque id) so the right IndexedDB keys are known synchronously at page load,
 * before the /api/auth/me roundtrip finishes. Auth transitions (login/logout) reload the
 * page, so the namespace in use always belongs to the signed-in user — two accounts on one
 * browser can never see or overwrite each other's local data.
 */
export const UID_KEY = 'travel-planner:uid';
const UNAME_KEY = 'travel-planner:uname';
/**
 * Set when the user unticked "Ghi nhớ trên máy này" (S2, shared machine). The account
 * pin itself stays in localStorage — sessionStorage is per TAB, so a new tab would run the
 * 'anon' namespace while signed in. With the flag the device data is only opened after
 * the server confirms the session: no offline entry, no "Mở dữ liệu trên máy".
 */
const EPHEMERAL_KEY = 'travel-planner:ephemeral';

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

/**
 * Pin the account. `ephemeral` true/false records the remember choice of a fresh sign-in;
 * omitted (the /me check on every start) leaves the recorded choice alone.
 */
export function setCachedUser(id: string, username: string, ephemeral?: boolean): void {
  try {
    localStorage.removeItem(wipedKey(id)); // signed in again: this account's data is live
    localStorage.setItem(UID_KEY, id);
    localStorage.setItem(UNAME_KEY, username);
    if (ephemeral === true) localStorage.setItem(EPHEMERAL_KEY, '1');
    else if (ephemeral === false) localStorage.removeItem(EPHEMERAL_KEY);
  } catch {
    // Private mode: namespacing degrades to 'anon', isolation still holds within the session.
  }
}

/** Drop both keys (logout) so the next sign-in on a shared browser starts clean. */
export function clearCachedUser(): void {
  try {
    localStorage.removeItem(UID_KEY);
    localStorage.removeItem(UNAME_KEY);
    localStorage.removeItem(EPHEMERAL_KEY);
  } catch {
    // ignore
  }
}

/** True when this device's account was signed in WITHOUT "Ghi nhớ trên máy này" (S2). */
export function isEphemeralUser(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(EPHEMERAL_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Wipe marker (code review PR #46). "Thoát và xóa dữ liệu" / "Xóa tài khoản" delete this
 * account's IndexedDB keys — but another open tab of the same account still holds the
 * data in memory and would write it straight back. localStorage is shared synchronously
 * across tabs, so the wiping tab sets this marker FIRST and every writer checks it.
 */
const wipedKey = (uid: string) => `travel-planner:wiped:${uid}`;
/** The account this page was loaded for (its stores' keys are namespaced by it). */
const PAGE_UID = cachedUserId();

export function markLocalDataWiped(): void {
  const uid = cachedUserId();
  try {
    if (uid) localStorage.setItem(wipedKey(uid), '1');
  } catch {
    // ignore
  }
}

/** True once another tab (or this one) wiped this page's account data: never write it back. */
export function localDataWiped(): boolean {
  try {
    return PAGE_UID !== null && localStorage.getItem(wipedKey(PAGE_UID)) === '1';
  } catch {
    return false;
  }
}

/** Storage key for this page-load's user (or 'anon' before the first login). */
export function storageKey(base: string): string {
  return `${base}:${cachedUserId() ?? 'anon'}`;
}
