import { create } from 'zustand';
import { api, ApiError, isNetworkError, type AuthUser } from '../lib/api';
import {
  cachedUserId,
  cachedUsername,
  clearCachedUser,
  isEphemeralUser,
  setCachedUser,
  UID_KEY,
} from '../lib/userKey';

type AuthStatus = 'unknown' | 'authed' | 'guest';

let checkInFlight: Promise<void> | null = null;
/** A password change on its way (#109): it bumps token_version, so a sync request sent
 *  with the old cookie meanwhile gets 401 — its re-check waits for this to settle (the new
 *  cookie is stored by then) instead of signing out right after "Đã đổi mật khẩu". */
let passwordChange: Promise<unknown> | null = null;
/** The same for the OTHER tabs of this browser (they share the cookie): a mark
 *  "<start time>:<token>" while a change is on its way. A tab whose request got 401
 *  meanwhile waits for it to go — at most CHANGE_WAIT_MS, so a tab closed mid-change
 *  cannot hold it. Each change removes only its own mark: a later change in another tab
 *  has replaced it and is still running (review PR #115). */
const CHANGE_MARK = 'travel-planner:password-change';
const CHANGE_WAIT_MS = 30_000;
function markPasswordChange(): () => void {
  const mark = `${Date.now()}:${Math.random().toString(36).slice(2)}`;
  try {
    localStorage.setItem(CHANGE_MARK, mark);
  } catch {
    // Storage off (private mode): only this tab is covered.
  }
  const unmark = () => {
    removeEventListener('pagehide', unmark);
    try {
      if (localStorage.getItem(CHANGE_MARK) === mark) localStorage.removeItem(CHANGE_MARK);
    } catch {
      // As above.
    }
  };
  // A tab closed mid-change must not leave its mark making the other tabs' sign-out
  // checks wait (review PR #115).
  addEventListener('pagehide', unmark);
  return unmark;
}
function otherTabChanging(): boolean {
  try {
    const at = Number(localStorage.getItem(CHANGE_MARK)?.split(':')[0]);
    return at > 0 && Date.now() - at < CHANGE_WAIT_MS;
  } catch {
    return false;
  }
}
async function passwordChangeSettled(): Promise<void> {
  if (passwordChange) await passwordChange;
  while (otherTabChanging()) await new Promise((r) => setTimeout(r, 200));
}
/** "Không rõ đã đổi chưa" is on screen (#109): a sign-out now would close the dialog
 *  before the user reads which password to try — it waits until the dialog goes. Set by
 *  the dialog itself (holdExpiry), only while it is open, so its unmount always clears it
 *  (review PR #115). */
let expiryHeld = false;
let expiryPending = false;

/** #109: the change may or may not have gone through — which password to try. */
export const PASSWORD_UNCLEAR =
  'Chưa nhận được xác nhận từ máy chủ — không rõ mật khẩu đã được đổi hay chưa. Nếu phải đăng nhập lại: thử mật khẩu mới trước, không được thì dùng mật khẩu cũ.';

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  /** Server unreachable while checking — distinct from being logged out. */
  unreachable: boolean;
  /** The /me check failed with a server error (not network, not 401) — user can retry. */
  serverError: boolean;
  /** Ask the server whether the session cookie is valid. */
  check: () => Promise<void>;
  /** Returns an error message to show, or null on success (which reloads the page).
   *  remember=false (S2): shared machine — no offline entry until the server confirms. */
  login: (username: string, password: string, remember?: boolean) => Promise<string | null>;
  /** Returns an error message to show, or null on success (which reloads the page). */
  register: (username: string, password: string, inviteCode: string) => Promise<string | null>;
  /** Reset password via the admin reset code. Returns an error message, or null on success. */
  resetPassword: (username: string, password: string, resetCode: string) => Promise<string | null>;
  /**
   * Sign out. clearLocal also wipes this browser's namespaced IndexedDB data — the shared
   * -machine option. Dirty unpushed data triggers a confirm upstream, before this is called.
   */
  logout: (clearLocal?: boolean) => Promise<void>;
  /** S1 "Thoát trên các thiết bị khác": returns an error message, or null on success.
   *  This device stays signed in; nothing local is touched. */
  logoutOthers: () => Promise<string | null>;
  /** Issue #45: delete the account on the server, then wipe this device and reload.
   *  Returns an error message, or null on success (the page reloads). */
  deleteAccount: (username: string, password: string) => Promise<string | null>;
  /** Issue #109 "Đổi mật khẩu": null on success (other devices are signed out, this one
   *  stays in), else the message and the field it belongs to. */
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{
    message: string;
    field?: 'current' | 'new';
    /** The change may have gone through (no answer, timeout, 5xx). */
    unclear?: true;
    /** 401: this session is gone. */
    expired?: true;
  } | null>;
  /** A 401 happened anywhere: the session is gone. Dirty data is NOT touched. */
  expire: () => void;
  /** The change-password dialog shows "không rõ": hold any sign-out until releaseExpiry. */
  holdExpiry: () => void;
  /** The change-password dialog closed: a sign-out held back meanwhile happens now. */
  releaseExpiry: () => void;
  /**
   * A 401 on a request that may have left with a cookie another tab just replaced
   * ("Thoát trên các thiết bị khác" re-issues it, review PR #29): ask /me once with the
   * current cookie. Still 401 → expire() and true; fine (or no network) → false.
   */
  expireUnlessRotated: () => Promise<boolean>;
  /** The /me check behind expireUnlessRotated, without acting on it: 'ok' (signed in — the
   *  cookie may just have been rotated), 'expired' (401), 'unknown' (offline, server error,
   *  or not signed in here). */
  checkSession: () => Promise<'ok' | 'expired' | 'unknown'>;
  /** The session expired DURING use (not "never logged in", not offline) — the login
   *  screen says so and that unsynced changes are kept (spec §3.2, T4). */
  expired: boolean;
  /**
   * Server error on start (T4, spec §3.2): open the data already on this device with the
   * cached account instead of waiting — a traveller must still see the plan. No-op without
   * a cached account (nothing local belongs to anybody then). Sync retries on its own.
   */
  openLocal: () => void;
};

/**
 * After a successful login/registration the page reloads: the trips store and sync engine
 * namespace their IndexedDB keys by the cached user id read at page load, so a fresh load is
 * the simplest correct way to switch namespaces (see lib/userKey.ts).
 */
function enterSession(user: AuthUser, remember = true): null {
  setCachedUser(user.id, user.username, !remember);
  useAuth.setState({ status: 'authed', user, unreachable: false });
  if (typeof location !== 'undefined') location.reload();
  return null;
}

/** The server's 400 ("Invalid body") does not say which field — the login screen turns
 *  this into a message on the offending field (issue #17, lib/authValidation.ts). */
export const INVALID_INPUT = 'Thông tin nhập chưa hợp lệ';

/** This account's data on this device (namespaced IndexedDB keys). */
async function wipeLocalData(): Promise<void> {
  const { storageKey, markLocalDataWiped } = await import('../lib/userKey');
  const { del } = await import('idb-keyval');
  // First: other open tabs of this account stop writing (and reload) before the delete.
  markLocalDataWiped();
  try {
    // = FEEDBACK_DRAFT_KEY (lib/feedback), named here like the keys below: no import of
    // the feedback module just for its name.
    localStorage.removeItem(storageKey('travel-planner:feedback-draft'));
  } catch {
    /* private mode */
  }
  await Promise.all(
    [
      storageKey('travel-planner:trips'),
      storageKey('travel-planner:syncmeta'),
      storageKey('travel-planner:templates'),
    ].map((k) => del(k).catch(() => {})),
  );
}

function errorMessage(err: unknown, kind: 'login' | 'register'): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Sai tên đăng nhập hoặc mật khẩu';
    if (err.status === 403 && kind === 'register') return 'Mã mời không đúng';
    if (err.status === 409) return 'Tên đăng nhập đã có người dùng';
    if (err.status === 429) return 'Thử quá nhiều lần — tạm khóa khoảng 15 phút, thử lại sau.';
    if (err.status === 400) return INVALID_INPUT;
    return 'Lỗi máy chủ, thử lại sau';
  }
  return 'Không kết nối được máy chủ';
}

export const useAuth = create<AuthState>()((set, get) => ({
  status: 'unknown',
  user: null,
  unreachable: false,
  serverError: false,
  // One /me at a time: App and the error screen may both ask (issue #99 review) — a
  // second caller shares the answer instead of running its side effects twice.
  check: () =>
    (checkInFlight ??= (async () => {
      try {
        const { user } = await api.me();
        const pinned = cachedUserId();
        if (pinned && pinned !== user.id) {
          // The cookie belongs to a DIFFERENT account than this page-load's namespace
          // (another tab signed out and into another account). Continuing would push this
          // namespace's data into the wrong account — reload onto the right namespace first.
          setCachedUser(user.id, user.username);
          if (typeof location !== 'undefined') location.reload();
          return;
        }
        setCachedUser(user.id, user.username);
        set({ status: 'authed', user, unreachable: false, serverError: false });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          // Not remembered (S2): the browser-session cookie is gone — forget the account pin
          // too. IndexedDB is NOT wiped: unsynced work must survive until the next sign-in
          // sends it ("Thoát và xóa dữ liệu" is the explicit wipe).
          if (isEphemeralUser()) clearCachedUser();
          set({ status: 'guest', user: null, unreachable: false, serverError: false });
        } else if (isNetworkError(err)) {
          // Offline-open (review 1.4): the whole point of the app is working without signal.
          // With a cached user, enter an offline-authed session — local IndexedDB data is
          // fully usable, sync simply waits for the network. Without one, nothing local
          // belongs to anybody, so the login screen is correct.
          // Not remembered (S2): never open the device data without the server's word —
          // the login screen, which says a connection is needed.
          const id = isEphemeralUser() ? null : cachedUserId();
          if (id && get().status !== 'authed') {
            set({
              status: 'authed',
              user: { id, username: cachedUsername() ?? '?' },
              unreachable: true,
              serverError: false,
            });
          } else {
            // Already inside the app: a network blip never signs anybody out.
            const keep = id || get().status === 'authed';
            set({ unreachable: true, serverError: false, ...(keep ? {} : { status: 'guest' }) });
          }
        } else {
          // 5xx or anything unexpected (review 1.10): say so and offer a retry instead of
          // silently degrading to the login screen.
          set({ serverError: true, unreachable: false });
        }
      }
    })().finally(() => {
      checkInFlight = null;
    })),
  login: async (username, password, remember = true) => {
    try {
      const { user } = await api.login(username, password, remember);
      return enterSession(user, remember);
    } catch (err) {
      return errorMessage(err, 'login');
    }
  },
  register: async (username, password, inviteCode) => {
    try {
      const { user } = await api.register(username, password, inviteCode);
      return enterSession(user);
    } catch (err) {
      return errorMessage(err, 'register');
    }
  },
  resetPassword: async (username, password, resetCode) => {
    try {
      await api.resetPassword(username, password, resetCode);
      return null;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) return 'Mã khôi phục hoặc tên đăng nhập không đúng';
        if (err.status === 429) return 'Thử quá nhiều lần — tạm khóa khoảng 15 phút, thử lại sau.';
        if (err.status === 400) return INVALID_INPUT;
        return 'Lỗi máy chủ, thử lại sau';
      }
      return 'Không kết nối được máy chủ';
    }
  },
  logout: async (clearLocal = false) => {
    try {
      await api.logout();
    } catch {
      // Even if the request fails, drop locally: the cookie expires on its own anyway.
    }
    // Wipe BEFORE dropping the account pin: the keys are namespaced by it.
    if (clearLocal) await wipeLocalData();
    clearCachedUser();
    set({ status: 'guest', user: null });
    // Reload so the other user's in-memory state never leaks into the login screen
    // or the next account's session on a shared browser.
    if (typeof location !== 'undefined') location.reload();
  },
  logoutOthers: async () => {
    try {
      await api.logoutOthers();
      return null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        get().expire();
        return 'Phiên đăng nhập hết hạn — đăng nhập lại rồi thử lại.';
      }
      return isNetworkError(err)
        ? 'Không kết nối được máy chủ — thử lại khi có mạng.'
        : 'Máy chủ đang gặp sự cố — thử lại sau.';
    }
  },
  deleteAccount: async (username, password) => {
    try {
      await api.deleteAccount(username, password);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) return 'Tên đăng nhập hoặc mật khẩu không đúng.';
        // 401 = the session itself is gone (revoked elsewhere, 90-day cap) — not a wrong
        // password: re-checked like every other 401, then the login screen (review PR #46).
        if (err.status === 401) {
          const expired = await get().expireUnlessRotated();
          return expired
            ? 'Phiên đăng nhập hết hạn — đăng nhập lại rồi thử lại.'
            : 'Phiên vừa được làm mới — thử lại.';
        }
        if (err.status === 429) return 'Thử quá nhiều lần — tạm khóa khoảng 15 phút, thử lại sau.';
        if (err.status === 400) return INVALID_INPUT;
        return 'Máy chủ đang gặp sự cố — thử lại sau.';
      }
      return 'Không kết nối được máy chủ — cần mạng để xóa tài khoản.';
    }
    // The account is gone on the server: nothing on this device belongs to anyone now.
    await wipeLocalData();
    clearCachedUser();
    set({ status: 'guest', user: null });
    if (typeof location !== 'undefined') location.reload();
    return null;
  },
  changePassword: async (currentPassword, newPassword) => {
    const unmark = markPasswordChange();
    const request = api.changePassword(currentPassword, newPassword);
    const settled = request.catch(() => undefined);
    passwordChange = settled;
    void settled.then(() => {
      unmark();
      if (passwordChange === settled) passwordChange = null;
    });
    try {
      await request;
      return null;
    } catch (err) {
      // No answer — no status at all (a 200 is success even if its body was lost, see
      // api.changePassword), or the request timed out: the server may or may not have
      // changed it, and may still be doing it (two PBKDF2 runs) — no check made now can
      // prove it did not (review PR #115). Say it is unclear and which password to try,
      // instead of a "not changed" that sends the user back with the old one; the dialog
      // holds any sign-out until it closes, so this is read.
      if (!(err instanceof ApiError)) return { unclear: true, message: PASSWORD_UNCLEAR };
      const error = (err.body as { error?: string } | undefined)?.error;
      // A 403 is a wrong password only when the endpoint says so: the Origin check answers
      // 403 "Forbidden" too, and must not clear a correct password (review PR #115).
      if (err.status === 403)
        return error === 'Invalid credentials'
          ? { message: 'Mật khẩu hiện tại không đúng.', field: 'current' }
          : { message: 'Máy chủ từ chối yêu cầu — tải lại trang rồi thử lại.' };
      // 401 = the session itself is gone, not a wrong password (as for deleteAccount).
      if (err.status === 401) {
        const expired = await get().expireUnlessRotated();
        return {
          // The dialog keeps the "không rõ" advice when an earlier try was unclear: that
          // change may be what ended this session (review PR #115).
          ...(expired ? { expired: true as const } : {}),
          message: expired
            ? 'Phiên đăng nhập hết hạn — đăng nhập lại rồi thử lại.'
            : 'Phiên vừa được làm mới — thử lại.',
        };
      }
      if (err.status === 429)
        return { message: 'Thử quá nhiều lần — tạm khóa khoảng 15 phút, thử lại sau.' };
      // 409: the password or the sessions changed on another device during this request
      // (review PR #115) — nothing was written here.
      if (err.status === 409)
        return {
          message:
            'Mật khẩu vừa được đổi hoặc phiên vừa được thoát trên thiết bị khác — chưa đổi gì. Đăng nhập lại rồi thử lại.',
        };
      if (err.status === 400) {
        const same = error === 'Same password';
        return same
          ? { message: 'Mật khẩu mới phải khác mật khẩu hiện tại.', field: 'new' }
          : { message: INVALID_INPUT };
      }
      // A 5xx or anything else unexpected: the write may have committed before it failed
      // (e.g. D1 "Network connection lost" after the batch, an edge 502/524) — as unclear
      // as no answer at all (review PR #115).
      return { unclear: true, message: PASSWORD_UNCLEAR };
    }
  },
  expireUnlessRotated: async () => {
    await passwordChangeSettled();
    if ((await get().checkSession()) !== 'expired') return false;
    get().expire();
    return true;
  },
  checkSession: async () => {
    if (get().status !== 'authed') return 'unknown';
    try {
      await api.me();
      return 'ok';
    } catch (err) {
      return err instanceof ApiError && err.status === 401 ? 'expired' : 'unknown';
    }
  },
  holdExpiry: () => {
    expiryHeld = true;
  },
  expire: () => {
    if (expiryHeld) {
      expiryPending = true;
      return;
    }
    if (get().status === 'authed') set({ status: 'guest', user: null, expired: true });
  },
  releaseExpiry: () => {
    expiryHeld = false;
    if (!expiryPending) return;
    expiryPending = false;
    get().expire();
  },
  expired: false,
  openLocal: () => {
    const id = isEphemeralUser() ? null : cachedUserId(); // S2: not on a shared machine
    if (!id) return;
    set({
      status: 'authed',
      user: { id, username: cachedUsername() ?? '?' },
      serverError: false,
      unreachable: false,
    });
  },
}));

/**
 * Cross-tab account protection (review 1.5): another tab signing into a different account
 * rewrites the cached user id — every other tab must reload before its next sync cycle,
 * or it would push this namespace's data into the wrong account.
 */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === UID_KEY && typeof location !== 'undefined') location.reload();
  });
}
