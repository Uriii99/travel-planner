import { cachedUserId } from './userKey';
import { DATA_VERSION } from '../types/dataVersion';
import type { Trip } from '../types/trip';
import type { Feedback } from '../types/feedbackSchema';
import type { ChecklistTemplate } from '../types/templateSchema';

/** Thin typed wrapper over the API. 401 is a first-class outcome: callers route it to auth. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Parsed error body when there is one (e.g. the 409 conflict payload). */
    public body?: unknown,
  ) {
    super(message);
  }
}

/** True for network-level failures (offline, DNS) as opposed to HTTP error statuses. */
export function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError;
}

async function req<T>(
  path: string,
  init?: RequestInit,
  /** Success is the status alone — the body is not read (see changePassword). */
  statusOnly = false,
): Promise<T> {
  // Pin the page-load's user id: the server rejects the call if the cookie meanwhile
  // switched to another account (multi-account shared-browser protection, review 1.5).
  const uid = cachedUserId();
  const headers: Record<string, string> = {
    ...(init?.body ? { 'content-type': 'application/json' } : {}),
    ...(uid ? { 'x-user-id': uid } : {}),
    'x-data-version': String(DATA_VERSION),
  };
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    const message =
      body && typeof body === 'object' && 'error' in body
        ? String(body.error)
        : `HTTP ${res.status}`;
    throw new ApiError(res.status, message, body);
  }
  if (statusOnly) return undefined as T;
  return (await res.json()) as T;
}

export type AuthUser = { id: string; username: string };

export type TripMeta = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  updatedAt: string;
  version: number;
};

export const api = {
  /** remember=false: "Ghi nhớ trên máy này" unticked — a browser-session cookie (S2). */
  login: (username: string, password: string, remember = true) =>
    req<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, remember }),
    }),
  register: (username: string, password: string, inviteCode: string) =>
    req<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, code: inviteCode }),
    }),
  logout: () => req<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  /** S1: end every OTHER session of this account; this one gets a fresh cookie. */
  logoutOthers: () => req<{ ok: true }>('/api/auth/logout-others', { method: 'POST' }),
  /** Issue #45: delete this account for good (exact username + current password). */
  deleteAccount: (username: string, password: string) =>
    req<{ ok: true }>('/api/auth/delete-account', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  /** Issue #109: new password with the current one; other sessions end, this one gets a
   *  fresh cookie. */
  // Done once the 200 is in (its Set-Cookie is applied with the headers): a body lost
  // after that must not read as "no answer — maybe not changed" (review PR #115). Capped
  // at a minute: a stalled connection must not keep the dialog (and this tab's 401
  // re-checks, which wait for it) hanging — it ends as "không rõ" like no answer.
  changePassword: (currentPassword: string, newPassword: string) =>
    req<void>(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
        signal: AbortSignal.timeout(60_000),
      },
      true,
    ),
  resetPassword: (username: string, password: string, resetCode: string) =>
    req<{ ok: true }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ username, password, code: resetCode }),
    }),
  me: () => req<{ user: AuthUser }>('/api/auth/me'),
  listTrips: () => req<{ trips: TripMeta[] }>('/api/trips'),
  getTrip: (id: string) => req<{ trip: Trip }>(`/api/trips/${encodeURIComponent(id)}`),
  putTrip: (trip: Trip) =>
    req<{ version: number; updatedAt: string }>(`/api/trips/${encodeURIComponent(trip.id)}`, {
      method: 'PUT',
      body: JSON.stringify(trip),
    }),
  deleteTrip: (id: string) =>
    req<{ ok: true }>(`/api/trips/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listTemplates: () => req<{ templates: ChecklistTemplate[] }>('/api/checklist-templates'),
  putTemplate: (tpl: ChecklistTemplate) =>
    req<{ ok: boolean }>(`/api/checklist-templates/${encodeURIComponent(tpl.id)}`, {
      method: 'PUT',
      body: JSON.stringify(tpl),
    }),
  deleteTemplate: (id: string) =>
    req<{ ok: boolean }>(`/api/checklist-templates/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  /** Issue #99: "Góp ý / Báo lỗi" → a GitHub issue (server side). */
  sendFeedback: (feedback: Feedback) =>
    req<{ ok: true }>('/api/feedback', { method: 'POST', body: JSON.stringify(feedback) }),
};
