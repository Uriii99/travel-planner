import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import { placesFromPhoton, photonSearchUrl } from '../src/lib/geo';
import { goongPlaces, vietmapPlaces, type Answer } from './geo/providers';
import {
  coordsFromPlaceHtml,
  ownPinFromPlaceHtml,
  isGoogleMapsUrl,
  isMapsPageHost,
  isShortMapsUrl,
  metresApart,
  parseGoogleMapsUrl,
  placeIdFromGoogleUrl,
  placeNameFromGoogleUrl,
} from '../src/lib/maps';
import {
  addressMatch,
  confidentMatch,
  fold,
  hasWords,
  isRelevant,
  linkTowns,
  mapsTextQuery,
  queryVariants,
  sameName,
  splitMapsQuery,
} from '../src/lib/mapsQuery';
import type { GeoResolveResponse, HealthResponse } from '../src/types/api';
import { MIN_CLIENT_DATA_VERSION } from '../src/types/dataVersion';
import { feedbackSchema } from '../src/types/feedbackSchema';
import type { Place } from '../src/types/trip';
import { tripSchema } from '../src/types/tripSchema';
import { templateSchema } from '../src/types/templateSchema';
import { constantTimeEqual, hashPassword, verifyPassword } from './auth/password';
import {
  clearAuthKeys,
  FEEDBACK_LIMIT,
  FEEDBACK_WINDOW_MS,
  feedbackKey,
  unhit,
  hit,
  hitAuthKeys,
  withinLimit,
} from './auth/rateLimit';
import {
  createSessionToken,
  SESSION_MAX_MS,
  SESSION_TTL_MS,
  verifySessionToken,
  type SessionUser,
} from './auth/session';
import { createFeedbackIssue, feedbackIssue } from './feedback';

const MAX_REDIRECTS = 3;
const MAX_BODY_BYTES = 1_000_000;
const SESSION_COOKIE = '__Host-session';
// Active sessions slide forward: once fewer than this many ms remain, the next request
// silently re-keys the cookie for a fresh 30 days (an active user never falls out).
const RENEW_WITHIN_MS = 7 * 24 * 60 * 60 * 1000;

/** Valid-format hash of a nonexistent password: keeps wrong-user logins as slow as wrong-password ones. */
const DUMMY_HASH =
  'pbkdf2-sha256-c100k$600000$4v9RT2DrUH48q5dunV+Weg==$pbrIAL4JCQplLNDCsYx+mKTEc8hVze7pKx6xy/+85nc=';

type Bindings = Env & {
  INVITE_CODE?: string;
  RESET_CODE?: string;
  SESSION_SECRET?: string;
  LEGACY_OWNER_USERNAME?: string;
  VIETMAP_API_KEY?: string;
  GOONG_API_KEY?: string;
  /** Issue #99: fine-grained token, this repo only, Issues read/write. Unset = 503. */
  GITHUB_FEEDBACK_TOKEN?: string;
};
type Variables = { user: SessionUser };

// Short links are followed; a full Google Maps link that only names the place (issue #2)
// comes here too, to be located by name.
const resolveQuery = z.object({
  url: z
    .string()
    .max(2000)
    .refine((u) => isShortMapsUrl(u) || isGoogleMapsUrl(u)),
});
/**
 * Usernames are case-SENSITIVE (issue #34): stored and compared exactly as typed —
 * "TestUser" must log in as "TestUser". Two accounts differing only in case are refused
 * by a unique index on lower(username) (migrations/0005). The per-username rate limit is
 * keyed case-insensitively (auth/rateLimit.ts), so changing case gains no extra attempts.
 * Every account created before #34 was stored lowercase.
 */
const usernameSchema = z
  .string()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z0-9._-]+$/);
const passwordSchema = z.string().min(12).max(200);
// `remember` only on login (S2): credentialsBody below is shared with reset-password.
const loginBody = z.object({
  username: usernameSchema,
  password: z.string().min(1).max(200),
  remember: z.boolean().optional(),
});
// Issue #45: deleting the account needs the exact username (typed, as a deliberate act)
// and the current password.
const deleteAccountBody = z.object({
  username: usernameSchema,
  password: z.string().min(1).max(200),
});
// Issue #109: changing the password needs the current one (signed in is not enough — a
// borrowed unlocked phone must not be able to lock the owner out) and a valid new one.
const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});
// Register and reset share the exact same shape; `code` is the invite for register,
// the admin reset code for reset-password.
const credentialsBody = z.object({
  username: usernameSchema,
  password: passwordSchema,
  code: z.string().min(1).max(200),
});

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>().basePath('/api');

app.use(
  secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  }),
);
app.use(async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
});

// Cheap early rejection of oversized bodies; readJson below is the backstop for chunked ones.
app.use(async (c, next) => {
  if (Number(c.req.header('content-length') ?? 0) > MAX_BODY_BYTES)
    return c.json({ error: 'Payload too large' }, 413);
  await next();
});

// Mutations must come from the app's own pages: same-host Origin, never absent.
app.use(async (c, next) => {
  if (!['POST', 'PUT', 'DELETE'].includes(c.req.method)) return next();
  const origin = c.req.header('origin');
  let originHost: string | undefined;
  try {
    originHost = origin ? new URL(origin).host : undefined;
  } catch {
    originHost = undefined;
  }
  if (!originHost || originHost !== c.req.header('host'))
    return c.json({ error: 'Forbidden' }, 403);
  await next();
});

const OPEN_PATHS = new Set([
  '/api/health',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/reset-password',
  // Logout stays open on purpose: it must clear the cookie even when the session inside it
  // is already dead (expired, reset, rotated secret) — otherwise it can never be cleared.
  '/api/auth/logout',
]);

const cookieToken = (header: string | undefined): string | undefined => {
  for (const part of header?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === SESSION_COOKIE) return part.slice(eq + 1).trim();
  }
  return undefined;
};

/**
 * Read a JSON body with a hard byte cap regardless of framing: content-length is only a
 * hint and chunked bodies otherwise bypass it. Returns null when unreadable or oversized.
 */
async function readJson(c: {
  req: { arrayBuffer: () => Promise<ArrayBuffer> };
}): Promise<unknown | null> {
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return null;
  }
}

// Everything under /api requires a valid session except the open paths.
// The session user is stashed in the context so handlers can isolate data per user.
app.use(async (c, next) => {
  if (OPEN_PATHS.has(c.req.path)) return next();
  if (!c.env.SESSION_SECRET) return c.json({ error: 'Unauthorized' }, 401);
  const user = await verifySessionToken(cookieToken(c.req.header('cookie')), c.env.SESSION_SECRET);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  // HMAC proves authenticity; the session row proves the session is still alive (issue
  // #44: "Thoát" deletes it) and holds its absolute expiry; token_version kills every
  // session at once on a password change. One small indexed read, as before.
  const userRow = await c.env.DB.prepare(
    'SELECT u.token_version, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.user_id = ?',
  )
    .bind(user.sid, user.userId)
    .first<{ token_version: number; expires_at: number }>();
  if (!userRow || userRow.token_version !== user.tv || !(Number(userRow.expires_at) > Date.now()))
    return c.json({ error: 'Unauthorized' }, 401);
  // Defense in depth for shared browsers: when the client pins a user id, it must be the
  // session's own — a stale tab of account A can never push A's data into B's account.
  const pinnedUser = c.req.header('x-user-id');
  if (pinnedUser && pinnedUser !== user.userId) return c.json({ error: 'Unauthorized' }, 401);
  c.set('user', user);
  // Sliding renewal: active users never hit the 30-day wall mid-trip. The renewed cookie
  // keeps the session's `rm` — otherwise a "not remembered" session would turn into a
  // 30-day cookie at its first renewal (S2).
  // Never past the session row's absolute expiry (SESSION_MAX_MS from sign-in).
  const notAfter = Number(userRow.expires_at);
  if (user.exp !== undefined && user.exp - Date.now() < RENEW_WITHIN_MS && notAfter > user.exp) {
    const now = Date.now();
    const fresh = await createSessionToken(c.env.SESSION_SECRET, user, now, notAfter);
    c.header(
      'Set-Cookie',
      sessionCookie(fresh, user.rm !== false, Math.min(SESSION_TTL_MS, notAfter - now)),
    );
  }
  await next();
});

// A build older than the data it can draw (a newer booking type or category) is refused
// trip calls with 426; the app then asks for an update. Registered after the auth check so
// an expired session still gets 401 (and logs out), and auth stays open so the old build
// is not signed out by it.
app.use(async (c, next) => {
  if (!/^\/api\/trips(\/|$)/.test(c.req.path)) return next();
  // A build sent before the header existed (pre-#74) has no version: it counts as 1. Since
  // data version 2 (#79, booking.payment) it is refused too, on purpose — it would strip the
  // new field on push. It cannot show the update bar, but no such build is stuck: builds
  // before #24 use registerType 'autoUpdate' (next load is the new build), and #24 on have
  // the "Có bản mới" prompt with a periodic update check. A header that is present but not a
  // number is refused.
  const sent = c.req.header('x-data-version');
  const version = sent === undefined ? 1 : Number(sent);
  if (!(version >= MIN_CLIENT_DATA_VERSION)) return c.json({ error: 'upgrade' }, 426);
  await next();
});

app.get('/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1 FROM trips LIMIT 1').first();
    return c.json<HealthResponse>({ ok: true, time: new Date().toISOString() });
  } catch (err) {
    console.error('health check failed', err);
    return c.json<HealthResponse>({ ok: false, error: 'Database unavailable' }, 500);
  }
});

// ---------- Auth ----------

/**
 * The session cookie. Not remembered (S2, shared machine): no Max-Age — a browser-session
 * cookie, gone when the browser closes. The token inside still expires after 30 days.
 */
function sessionCookie(token: string, remember = true, maxAgeMs = SESSION_TTL_MS): string {
  const base = `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/`;
  return remember ? `${base}; Max-Age=${Math.floor(maxAgeMs / 1000)}` : base;
}

/**
 * Open a server-side session (issue #44) and return its id. Expired rows of the same user
 * are swept on the way, so the table never grows without bound.
 */
async function openSession(db: D1Database, userId: string, now = Date.now()): Promise<string> {
  const sid = crypto.randomUUID();
  // Every user's expired rows, not just this user's: accounts that never sign in again
  // must not keep theirs forever (code review PR #46).
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now).run();
  await db
    .prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(sid, userId, now, now + SESSION_MAX_MS)
    .run();
  return sid;
}

function codeMatches(given: string, secret: string): boolean {
  return constantTimeEqual(new TextEncoder().encode(given), new TextEncoder().encode(secret));
}

const clientIp = (c: { req: { header: (n: string) => string | undefined } }) =>
  c.req.header('cf-connecting-ip') ?? 'unknown';

app.post('/auth/register', async (c) => {
  if (!c.env.SESSION_SECRET || !c.env.INVITE_CODE) {
    console.error('auth secrets are not configured');
    return c.json({ error: 'Internal error' }, 500);
  }
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = credentialsBody.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const body = parsed.data;

  const now = Date.now();
  const ip = clientIp(c);
  // Invite guessing now burns the same budget as password guessing — unlimited 403s are gone.
  if (await hitAuthKeys(c.env.DB, ip, body.username, now))
    return c.json({ error: 'Too many attempts, try again later' }, 429);
  if (!codeMatches(body.code, c.env.INVITE_CODE))
    return c.json({ error: 'Invalid invite code' }, 403);

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(body.password);
  const nowIso = new Date().toISOString();
  try {
    await c.env.DB.prepare(
      'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
    )
      .bind(id, body.username, passwordHash, nowIso)
      .run();
  } catch (err) {
    if (err instanceof Error && err.message.includes('UNIQUE'))
      return c.json({ error: 'Username already taken' }, 409);
    throw err;
  }
  // Legacy rows (user_id = '') go only to the designated owner, never to whoever happens
  // to register first — otherwise a relative registering before the owner inherits everything.
  if (c.env.LEGACY_OWNER_USERNAME && body.username === c.env.LEGACY_OWNER_USERNAME) {
    await c.env.DB.prepare("UPDATE trips SET user_id = ? WHERE user_id = ''").bind(id).run();
    await c.env.DB.prepare("UPDATE checklist_templates SET user_id = ? WHERE user_id = ''")
      .bind(id)
      .run();
  }
  await clearAuthKeys(c.env.DB, ip, body.username);
  const sid = await openSession(c.env.DB, id);
  const token = await createSessionToken(c.env.SESSION_SECRET, {
    sid,
    userId: id,
    username: body.username,
    tv: 0,
  });
  c.header('Set-Cookie', sessionCookie(token));
  return c.json({ user: { id, username: body.username } }, 201);
});

app.post('/auth/login', async (c) => {
  if (!c.env.SESSION_SECRET) {
    console.error('auth secrets are not configured');
    return c.json({ error: 'Internal error' }, 500);
  }
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = loginBody.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const body = parsed.data;

  const now = Date.now();
  const ip = clientIp(c);
  // Counted BEFORE any hashing: the atomic upsert closes the parallel-request race and
  // rate limiting doubles as a CPU shield — limited requests never reach PBKDF2.
  if (await hitAuthKeys(c.env.DB, ip, body.username, now))
    return c.json({ error: 'Too many attempts, try again later' }, 429);

  const row = await c.env.DB.prepare(
    'SELECT id, password_hash, token_version FROM users WHERE username = ?',
  )
    .bind(body.username)
    .first<{ id: string; password_hash: string; token_version: number }>();
  // Unknown users still pay the full PBKDF2 cost against a dummy hash — the response
  // time can't reveal whether the account exists.
  const ok = await verifyPassword(body.password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) return c.json({ error: 'Invalid credentials' }, 401);
  await clearAuthKeys(c.env.DB, ip, body.username);
  const remember = body.remember !== false;
  const sid = await openSession(c.env.DB, row.id);
  const token = await createSessionToken(c.env.SESSION_SECRET, {
    sid,
    userId: row.id,
    username: body.username,
    tv: row.token_version,
    rm: remember,
  });
  c.header('Set-Cookie', sessionCookie(token, remember));
  return c.json({ user: { id: row.id, username: body.username } });
});

app.post('/auth/reset-password', async (c) => {
  if (!c.env.SESSION_SECRET || !c.env.RESET_CODE) {
    console.error('auth secrets are not configured');
    return c.json({ error: 'Internal error' }, 500);
  }
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = credentialsBody.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const body = parsed.data;

  const now = Date.now();
  const ip = clientIp(c);
  if (await hitAuthKeys(c.env.DB, ip, body.username, now))
    return c.json({ error: 'Too many attempts, try again later' }, 429);

  const row = await c.env.DB.prepare('SELECT id FROM users WHERE username = ?')
    .bind(body.username)
    .first<{ id: string }>();
  // RESET_CODE is an admin-only secret, separate from the family invite code — knowing the
  // invite must never be enough to take over someone's account.
  const codeOk = codeMatches(body.code, c.env.RESET_CODE);
  // Exactly one expensive crypto op on every path: response timing can reveal neither
  // code validity nor whether the username exists. Failed attempts are capped by the
  // rate limiter above, so the CPU cost stays bounded.
  const newHash = await hashPassword(body.password);
  if (!codeOk || !row) return c.json({ error: 'Invalid reset code or username' }, 403);
  await c.env.DB.prepare(
    'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?',
  )
    .bind(newHash, row.id)
    .run();
  // token_version already kills every session; drop the rows too (issue #44).
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id).run();
  await clearAuthKeys(c.env.DB, ip, body.username);
  return c.json({ ok: true });
});

app.post('/auth/logout', async (c) => {
  // Issue #44: revoke the session server-side, not just the cookie in this browser — a
  // copied cookie must stop working too. Expired or broken tokens have nothing to revoke.
  if (c.env.SESSION_SECRET) {
    const user = await verifySessionToken(
      cookieToken(c.req.header('cookie')),
      c.env.SESSION_SECRET,
    );
    if (user)
      await c.env.DB.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?')
        .bind(user.sid, user.userId)
        .run();
  }
  c.header(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
  );
  return c.json({ ok: true });
});

/**
 * "Thoát trên các thiết bị khác" (S1): bump token_version — every other session dies at
 * its next request (the middleware compares `tv`) — and re-issue THIS session's cookie with
 * the new version, keeping its remember choice, so the device in hand stays signed in.
 * Needs a session (not an open path). c.header replaces the renewal cookie the middleware
 * may have set: exactly one Set-Cookie leaves.
 */
app.post('/auth/logout-others', async (c) => {
  const user = c.get('user');
  if (!c.env.SESSION_SECRET) return c.json({ error: 'Unauthorized' }, 401);
  const row = await c.env.DB.prepare(
    'UPDATE users SET token_version = token_version + 1 WHERE id = ? RETURNING token_version',
  )
    .bind(user.userId)
    .first<{ token_version: number }>();
  if (!row) return c.json({ error: 'Unauthorized' }, 401);
  c.header(
    'Set-Cookie',
    await keepOnlyThisSession(c.env.DB, c.env.SESSION_SECRET, user, row.token_version),
  );
  return c.json({ ok: true });
});

/**
 * After a token_version bump ("Thoát trên các thiết bị khác", "Đổi mật khẩu" #109): the
 * other sessions' rows go too (issue #44); this one stays, re-issued with the new version,
 * its remember choice and its absolute expiry. Returns the Set-Cookie value — the caller's
 * c.header replaces the renewal cookie the middleware may have set: exactly one leaves.
 */
async function keepOnlyThisSession(
  db: D1Database,
  secret: string,
  user: SessionUser,
  tokenVersion: number,
): Promise<string> {
  await db
    .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
    .bind(user.userId, user.sid)
    .run();
  const session = await db
    .prepare('SELECT expires_at FROM sessions WHERE id = ?')
    .bind(user.sid)
    .first<{ expires_at: number }>();
  return thisSessionCookie(secret, user, tokenVersion, session?.expires_at);
}

/** This session's cookie under a new token_version, keeping its remember choice and its
 *  absolute expiry (`expiresAt` from its row; unknown → the full cap). */
async function thisSessionCookie(
  secret: string,
  user: SessionUser,
  tokenVersion: number,
  expiresAt: number | undefined,
): Promise<string> {
  const now = Date.now();
  const notAfter = Number(expiresAt ?? now + SESSION_MAX_MS);
  const token = await createSessionToken(secret, { ...user, tv: tokenVersion }, now, notAfter);
  return sessionCookie(token, user.rm !== false, Math.min(SESSION_TTL_MS, notAfter - now));
}

/**
 * Issue #109 "Đổi mật khẩu": the signed-in user sets a new password with the current one.
 * Attempts share the login rate limit (no password oracle); a wrong current password is
 * 403, not 401 — a 401 means the SESSION is dead and the client would sign out (as for
 * delete-account). Every other device is signed out (token_version + their session rows):
 * a password is changed when it may have leaked. This device stays signed in.
 */
app.post('/auth/change-password', async (c) => {
  const user = c.get('user');
  if (!c.env.SESSION_SECRET) return c.json({ error: 'Unauthorized' }, 401);
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = changePasswordBody.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const body = parsed.data;
  if (body.newPassword === body.currentPassword) return c.json({ error: 'Same password' }, 400);

  const ip = clientIp(c);
  if (await hitAuthKeys(c.env.DB, ip, user.username, Date.now()))
    return c.json({ error: 'Too many attempts, try again later' }, 429);
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.userId)
    .first<{ password_hash: string }>();
  const ok = await verifyPassword(body.currentPassword, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) return c.json({ error: 'Invalid credentials' }, 403);

  // The second PBKDF2 run only after the current password checked out: a wrong guess
  // costs one run, like a login.
  const newHash = await hashPassword(body.newPassword);
  // Everything else BEFORE the write (review PR #115): once it commits, this session's old
  // cookie is dead for every tab of this browser — the new one must leave at once, not
  // after more D1 round trips. A failed read only costs the cookie its exact expiry (the
  // session row still enforces it); the correct current password resets the counters, as
  // a login does, whatever the write below then finds.
  const session = await c.env.DB.prepare('SELECT expires_at FROM sessions WHERE id = ?')
    .bind(user.sid)
    .first<{ expires_at: number }>()
    .catch(() => null);
  await clearAuthKeys(c.env.DB, ip, user.username).catch(() => {});
  // Written only if nothing moved during the two PBKDF2 runs (review PR #115): the
  // password is still the one just checked and this session's version still current — a
  // change made meanwhile from another device is never overwritten, and a session revoked
  // meanwhile cannot change it. One batch = one transaction: the other sessions go only
  // together with the new password (the DELETE checks the new hash is in place).
  const [updated] = await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ? AND password_hash = ? AND token_version = ?',
    ).bind(newHash, user.userId, row.password_hash, user.tv),
    c.env.DB.prepare(
      'DELETE FROM sessions WHERE user_id = ? AND id != ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND password_hash = ?)',
    ).bind(user.userId, user.sid, user.userId, newHash),
  ]);
  if (!updated?.meta.changes) return c.json({ error: 'Changed elsewhere' }, 409);

  c.header(
    'Set-Cookie',
    await thisSessionCookie(c.env.SESSION_SECRET, user, user.tv + 1, session?.expires_at),
  );
  return c.json({ ok: true });
});

/**
 * Issue #45: delete the signed-in account for good — the user row, every trip (soft-
 * deleted ones included), checklist templates and every session. Needs a session AND the
 * exact username + password (attempts share the login rate limit, so this is no password
 * oracle). Irreversible by design; the client wipes this device's data afterwards.
 */
app.post('/auth/delete-account', async (c) => {
  const user = c.get('user');
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = deleteAccountBody.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const body = parsed.data;

  const ip = clientIp(c);
  if (await hitAuthKeys(c.env.DB, ip, user.username, Date.now()))
    return c.json({ error: 'Too many attempts, try again later' }, 429);
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.userId)
    .first<{ password_hash: string }>();
  // Always one PBKDF2 run, whichever check fails — no timing hint about which.
  const ok = await verifyPassword(body.password, row?.password_hash ?? DUMMY_HASH);
  // 403, not 401: a 401 here means the SESSION is dead (auth middleware) — the client
  // must be able to tell "wrong password" from "sign in again" (code review PR #46).
  if (!row || !ok || body.username !== user.username)
    return c.json({ error: 'Invalid credentials' }, 403);

  // One batch = one transaction in D1: never a half-deleted account (code review PR #46).
  await c.env.DB.batch(
    [
      'DELETE FROM trips WHERE user_id = ?',
      'DELETE FROM checklist_templates WHERE user_id = ?',
      'DELETE FROM sessions WHERE user_id = ?',
      'DELETE FROM users WHERE id = ?',
    ].map((sql) => c.env.DB.prepare(sql).bind(user.userId)),
  );
  await clearAuthKeys(c.env.DB, ip, user.username);
  c.header(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
  );
  return c.json({ ok: true });
});

app.get('/auth/me', (c) => {
  const user = c.get('user');
  return c.json({ user: { id: user.userId, username: user.username } });
});

// ---------- Feedback (issue #99) ----------

// "Góp ý / Báo lỗi": signed-in users only (auth middleware), 5 reports per hour each,
// turned into a GitHub issue. Nothing is stored here besides the rate-limit counter.
app.post('/feedback', async (c) => {
  const user = c.get('user');
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = feedbackSchema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const token = c.env.GITHUB_FEEDBACK_TOKEN;
  // Not configured: say so before spending the user's budget.
  if (!token) return c.json({ error: 'Feedback unavailable' }, 503);
  const key = feedbackKey(user.userId);
  const countedAt = Date.now();
  const count = await hit(c.env.DB, key, FEEDBACK_WINDOW_MS, countedAt);
  if (!withinLimit(count, FEEDBACK_LIMIT)) {
    // A refused send is not a report: the counter keeps counting real sends only, so a
    // later refund never leaves it one too high.
    await unhit(c.env.DB, key, countedAt);
    return c.json({ error: 'Too many reports' }, 429);
  }
  const outcome = await createFeedbackIssue(
    token,
    feedbackIssue(parsed.data, user.username, new Date()),
  );
  if (outcome === 'created') return c.json({ ok: true }, 201);
  // No clear answer (5xx, timeout, dropped connection): GitHub may still have created it — the slot stays spent and the client
  // says "maybe sent" instead of inviting a retry (no duplicate issues past the limit).
  if (outcome === 'unknown') return c.json({ error: 'Feedback maybe sent' }, 504);
  // Counted before the call so parallel sends cannot slip past the limit; a report GitHub
  // surely did not create gives its slot back, so an outage never locks the user out.
  await unhit(c.env.DB, key, countedAt);
  // A token GitHub rejects is a setup gap like a missing one: same 503.
  return outcome === 'setup'
    ? c.json({ error: 'Feedback unavailable' }, 503)
    : c.json({ error: 'Feedback unavailable' }, 502);
});

// ---------- Trips ----------

type TripRow = { id: string; data: string; version: number; updated_at: string };

const rowToTrip = (row: TripRow) => ({
  ...JSON.parse(row.data),
  version: row.version,
  updatedAt: row.updated_at,
});

app.get('/trips', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, json_extract(data, '$.name') AS name,
            json_extract(data, '$.startDate') AS startDate,
            json_extract(data, '$.endDate') AS endDate,
            version, updated_at AS updatedAt
     FROM trips WHERE deleted_at IS NULL AND user_id = ? ORDER BY updated_at DESC`,
  )
    .bind(c.get('user').userId)
    .all();
  return c.json({ trips: results });
});

app.get('/trips/:id', async (c) => {
  const row = await c.env.DB.prepare(
    'SELECT * FROM trips WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
  )
    .bind(c.req.param('id'), c.get('user').userId)
    .first<TripRow>();
  if (!row) return c.json({ error: 'Not found' }, 404);
  return c.json({ trip: rowToTrip(row) });
});

app.put('/trips/:id', async (c) => {
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = tripSchema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const trip = parsed.data;
  if (trip.id !== c.req.param('id')) return c.json({ error: 'Invalid body' }, 400);
  const userId = c.get('user').userId;

  // A soft-deleted row is tombstoned: re-creating under the same id would either collide
  // with it or silently resurrect — the client must pick a fresh id instead.
  const anyRow = await c.env.DB.prepare(
    'SELECT user_id, version, deleted_at FROM trips WHERE id = ?',
  )
    .bind(trip.id)
    .first<{ user_id: string; version: number; deleted_at: string | null }>();

  const now = new Date().toISOString();
  if (!anyRow) {
    // Creation is only valid for a brand-new trip (version 1).
    if (trip.version !== 1) return c.json({ error: 'Conflict', current: null }, 409);
    // Only while the account exists, checked in the SAME statement: a push that passed the
    // session check just before "Xóa tài khoản" committed must not leave an orphan row
    // behind (code review PR #46).
    const inserted = await c.env.DB.prepare(
      `INSERT INTO trips (id, data, version, updated_at, user_id)
       SELECT ?1, ?2, 1, ?3, ?4 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?4)`,
    )
      .bind(trip.id, JSON.stringify({ ...trip, version: 1, updatedAt: now }), now, userId)
      .run();
    if (inserted.meta.changes === 0) return c.json({ error: 'Unauthorized' }, 401);
    return c.json({ version: 1, updatedAt: now }, 201);
  }
  if (anyRow.user_id !== userId) return c.json({ error: 'Not found' }, 404);
  // 410 Gone — distinct from 404/409 so the client can offer restore-or-discard explicitly.
  if (anyRow.deleted_at) return c.json({ error: 'Trip was deleted', gone: true }, 410);

  // Atomic compare-and-swap: the WHERE version = ? clause is the optimistic lock.
  const data = JSON.stringify({ ...trip, version: anyRow.version + 1, updatedAt: now });
  const result = await c.env.DB.prepare(
    'UPDATE trips SET data = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ? AND user_id = ? AND deleted_at IS NULL',
  )
    .bind(data, now, trip.id, trip.version, userId)
    .run();
  if (result.meta.changes === 0) {
    const current = await c.env.DB.prepare(
      'SELECT * FROM trips WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
    )
      .bind(trip.id, userId)
      .first<TripRow>();
    return c.json({ error: 'Conflict', current: current ? rowToTrip(current) : null }, 409);
  }
  return c.json({ version: anyRow.version + 1, updatedAt: now });
});

// ---------- Checklist templates (GĐ4) ----------
// Per-user rows; every statement is scoped by the session's user_id (IDOR-safe). The
// table has no FK/size guard of its own, so the count cap bounds what one account can
// store (otherwise unlimited 200-item rows per user).

const MAX_TEMPLATES_PER_USER = 50;
const templateItems = templateSchema.shape.items;

app.get('/checklist-templates', async (c) => {
  const userId = c.get('user').userId;
  const { results } = await c.env.DB.prepare(
    'SELECT id, name, data FROM checklist_templates WHERE user_id = ? ORDER BY rowid DESC LIMIT ?',
  )
    .bind(userId, MAX_TEMPLATES_PER_USER)
    .all<{ id: string; name: string; data: string }>();
  const templates = [];
  for (const r of results) {
    // A corrupt/legacy row must not 500 the whole list — skip it.
    let items: unknown;
    try {
      items = JSON.parse(r.data);
    } catch {
      continue;
    }
    const ok = templateItems.safeParse(items);
    if (ok.success) templates.push({ id: r.id, name: r.name, items: ok.data });
  }
  return c.json({ templates });
});

app.put('/checklist-templates/:id', async (c) => {
  const raw = await readJson(c);
  if (raw === null) return c.json({ error: 'Invalid body' }, 400);
  const parsed = templateSchema.safeParse(raw);
  if (!parsed.success) return c.json({ error: 'Invalid body' }, 400);
  const tpl = parsed.data;
  if (tpl.id !== c.req.param('id')) return c.json({ error: 'Invalid body' }, 400);
  const userId = c.get('user').userId;
  // One atomic statement (no check-then-act race): insert only while under the cap, or
  // update in place — but ONLY when the existing row is the caller's. A colliding id
  // owned by someone else changes nothing.
  const result = await c.env.DB.prepare(
    `INSERT INTO checklist_templates (id, name, data, user_id)
     SELECT ?1, ?2, ?3, ?4
     WHERE ((SELECT COUNT(*) FROM checklist_templates WHERE user_id = ?4) < ?5
        OR EXISTS (SELECT 1 FROM checklist_templates WHERE id = ?1 AND user_id = ?4))
       AND EXISTS (SELECT 1 FROM users WHERE id = ?4)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data
     WHERE checklist_templates.user_id = excluded.user_id`,
  )
    .bind(tpl.id, tpl.name, JSON.stringify(tpl.items), userId, MAX_TEMPLATES_PER_USER)
    .run();
  if (result.meta.changes > 0) return c.json({ ok: true });
  // The account was deleted while this request was in flight (code review PR #46).
  const alive = await c.env.DB.prepare('SELECT 1 AS ok FROM users WHERE id = ?')
    .bind(userId)
    .first();
  if (!alive) return c.json({ error: 'Unauthorized' }, 401);
  const owner = await c.env.DB.prepare('SELECT user_id FROM checklist_templates WHERE id = ?')
    .bind(tpl.id)
    .first<{ user_id: string }>();
  // Foreign id → 404 (never reveal that it exists); otherwise the cap was hit.
  if (owner && owner.user_id !== userId) return c.json({ error: 'Not found' }, 404);
  return c.json({ error: 'Too many templates' }, 409);
});

app.delete('/checklist-templates/:id', async (c) => {
  const userId = c.get('user').userId;
  await c.env.DB.prepare('DELETE FROM checklist_templates WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), userId)
    .run();
  // Idempotent: deleting something already gone (or not yours) is the same "ok".
  return c.json({ ok: true });
});

app.delete('/trips/:id', async (c) => {
  const result = await c.env.DB.prepare(
    'UPDATE trips SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
  )
    .bind(new Date().toISOString(), c.req.param('id'), c.get('user').userId)
    .run();
  if (result.meta.changes === 0) return c.json({ error: 'Not found' }, 404);
  return c.json({ ok: true });
});

/**
 * Expand a maps.app.goo.gl short link (browsers can't follow it cross-origin).
 * Only short-link hosts are fetched and only a Google Maps URL is returned, so this can't
 * be used as a generic proxy.
 */
/** Follow a maps.app.goo.gl link to the Google Maps URL behind it (no body is read). */
async function followShortLink(start: string, deadline: Deadline): Promise<string | null> {
  let url = start;
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    const signal = deadline.signal();
    if (!signal) return null;
    // Timed out / network error: the link cannot be resolved now (422), never a 500.
    const res = await fetch(url, { redirect: 'manual', signal }).catch(() => null);
    if (!res) return null;
    await res.body?.cancel();
    const location = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !location) return null;
    const next = new URL(location, url).toString();
    if (isGoogleMapsUrl(next)) return next;
    if (!isShortMapsUrl(next)) return null;
    url = next;
  }
  return null;
}

/**
 * A place page is read only this far: two seconds and half a megabyte at most. It runs
 * alongside the Photon text search (not before it), so a slow Google never costs the
 * fallback its queries (review phase-9).
 */
const PLACE_PAGE_TIMEOUT_MS = 2000;
const PLACE_PAGE_MAX_BYTES = 512 * 1024;

/** Read at most `max` bytes of a response body as text, then stop the download. */
async function readTextUpTo(res: Response, max: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < max) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  // One copy into a preallocated buffer: spreading every byte into a JS array costs CPU
  // time a Worker may not have (review phase-9).
  const bytes = new Uint8Array(Math.min(total, max));
  let at = 0;
  for (const c of chunks) {
    if (at >= bytes.length) break;
    const part = c.subarray(0, bytes.length - at);
    bytes.set(part, at);
    at += part.length;
  }
  return new TextDecoder().decode(bytes);
}

/** A place page is read from Google Maps hosts only — the same list the app accepts as
 *  Google Maps links (isMapsPageHost), never a wider pattern (SSRF guard, review phase-9). */
const isMapsPageUrl = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && isMapsPageHost(url.hostname);
  } catch {
    return false;
  }
};

/**
 * GET a Google Maps page, following redirects by hand so every hop is checked against
 * isMapsPageHost: a redirect to any other host is refused, never fetched.
 */
/** Google sent the Worker to its cookie-consent page: the place page is not readable here
 *  (often only from this colo, for now) — the consent page itself is never fetched (PR #96). */
const PAGE_CONSENT = 'consent';
const isConsentHost = (u: string) => {
  try {
    return /^consent\.google\./.test(new URL(u).hostname);
  } catch {
    return false;
  }
};
/** http: on a Maps page host becomes https: (the page guard only fetches https). */
const httpsUp = (u: string) =>
  u.startsWith('http://') && isMapsPageUrl(`https://${u.slice(7)}`) ? `https://${u.slice(7)}` : u;

async function fetchMapsPage(
  start: string,
  signal: AbortSignal,
): Promise<Response | null | typeof PAGE_CONSENT> {
  let url = httpsUp(start);
  // `<`, like followShortLink: at most MAX_REDIRECTS fetches (review phase-9).
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    if (isConsentHost(url)) return PAGE_CONSENT;
    if (!isMapsPageUrl(url)) return null;
    const res = await fetch(url, {
      redirect: 'manual',
      signal,
      headers: { accept: 'text/html', 'user-agent': 'Mozilla/5.0 (compatible; TravelPlanner/1.0)' },
    }).catch(() => null);
    if (!res) return null;
    if (res.status < 300 || res.status >= 400) return res;
    const location = res.headers.get('location');
    // cancel() rejects once the timeout has errored the stream: still just a miss (review phase-9).
    await res.body?.cancel().catch(() => {});
    if (!location) return null;
    try {
      url = httpsUp(new URL(location, url).toString());
    } catch {
      return null; // a malformed Location header
    }
  }
  return null;
}

/** The page was tried but gave no HTML (timeout, refused, error): unlike
 *  a page read with no pin, the text answer is then kept a day, not 30 (review phase-9). */
const PAGE_UNANSWERED = 'unanswered';

/**
 * A place from its Google Maps page, for a link whose URL names the place but carries no
 * coordinates (issue #2). The page's own pin is the exact spot, so no text guess is needed.
 * Failure (timeout, not a page, no pin) is null: the caller falls back to the text search.
 * The HTML is never logged.
 */
async function placeFromPage(
  url: string,
  budget: Deadline,
): Promise<PagePin | null | typeof PAGE_UNANSWERED> {
  const text = placeNameFromGoogleUrl(url);
  if (!text) return null;
  const signal = budget.signal(PLACE_PAGE_TIMEOUT_MS);
  if (!signal) return PAGE_UNANSWERED;
  const res = await fetchMapsPage(url, signal);
  // Consent depends on the colo and its cookies, so it is often passing: like an unanswered
  // page (a non-sure answer kept a day), but never fetched (PR #96 review).
  if (res === PAGE_CONSENT) return PAGE_UNANSWERED;
  if (!res) return PAGE_UNANSWERED;
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) {
    await res.body?.cancel().catch(() => {});
    return PAGE_UNANSWERED;
  }
  // The timeout can fire while the body streams in: that is a miss, not a 500 — the text
  // search still runs (review phase-9).
  const html = await readTextUpTo(res, PLACE_PAGE_MAX_BYTES).catch(() => null);
  if (html === null) return PAGE_UNANSWERED;
  // Sure only when the pin follows the place's own id; a lone pin without it is offered
  // as a suggestion instead (PR #96 review).
  const id = placeIdFromGoogleUrl(url);
  const own = id ? ownPinFromPlaceHtml(html, id) : null;
  const at = own ?? coordsFromPlaceHtml(html);
  if (!at) return null;
  // "Phở Thìn, 13 Lò Đúc, Hai Bà Trưng, Hà Nội": name and address apart, like the text
  // search does (locateByText) — not the whole string as the name (review phase-9).
  const q = splitMapsQuery(text);
  return {
    sure: !!own,
    place: {
      name: q.name,
      lat: at.lat,
      lng: at.lng,
      ...(q.address ? { address: q.address } : {}),
      mapsUrl: url,
    },
  };
}

/** A pin read from a place page; `sure` = it follows the place's own id. */
type PagePin = { place: Place; sure: boolean };

/**
 * A lone page pin (no id anchor) next to the text search: a sure text answer (name and town
 * checked) wins; otherwise the pin leads the suggestions, so the user picks the branch —
 * never a guess kept as the place for 30 days (PR #96 review).
 */
function withLonePin(
  pin: Place,
  text: Awaited<ReturnType<typeof locateByText>>,
): Awaited<ReturnType<typeof locateByText>> {
  // A sure text answer far from the page's pin may be another branch: then both are only
  // offered, the page's pin first (PR #96 review).
  const sure = text.found.place;
  // Near it: the same place — kept, at Google's own point (the storefront; a geocoder may sit
  // on the street's centre line) (PR #96 review).
  if (sure && metresApart(sure, pin) <= SAME_SPOT_M)
    return { ...text, found: { ...text.found, place: { ...sure, lat: pin.lat, lng: pin.lng } } };
  // The text answer is offered as its geocoder named it (its own name and address), so the
  // two rows differ — not as the link's name and address again (PR #96 review).
  // A text outage stays "partial" (`complete` kept): the pin is offered, but the branch the
  // search would have found may be missing — "try again" and 10 minutes, not a day (PR #96).
  if (sure)
    return {
      ...text,
      found: {
        query: text.found.query ?? pin.name,
        address: pin.address ?? '',
        candidates: [pin, text.hit ?? sure],
      },
    };
  // The pin's own twin is dropped; another name within a few metres stays pickable — a
  // neighbour in the same building, maybe the place itself (isTwin, PR #96 review).
  const others = (text.found.candidates ?? []).filter((c) => !isTwin(c, pin));
  return {
    ...text,
    found: {
      query: text.found.query ?? pin.name,
      address: text.found.address ?? pin.address ?? '',
      candidates: [pin, ...others].slice(0, 5),
    },
  };
}

/**
 * One time budget for a whole /geo/resolve (redirect + up to 3 query variants), kept under
 * the client's wait — the import preview gives up after 10 s, so a slow geocoder must not
 * turn an answer that is nearly there into "không lấy được" (second review of PR #31).
 */
// 8 s: ~2 s of the client's 10 s stay for the network round trip and the cache lookup.
// Each of the 3 query variants gets ≤ 2.5 s, so ≤ 7.5 s, shared with the redirect. Within
// it, VietMap gets ≤ 1.2 s, then Goong its own ≤ 1 s (≤ 2.2 s together); Photon is sent at
// 0.5 s at the latest if they are not sure yet, alongside them, still with its full 2 s as
// before #91. Billed sources wait for the page (≤ 2 s, review #92) and then get their own
// window, so the variant that waited can run past 2.5 s — the address one, VietMap only:
// ≤ ~3.2 s — and the last variant gets what is left (PR #96 review). When the budget
// runs out, the last variant is skipped and the answer is cached briefly at most (PR #60
// review, review #92).
const RESOLVE_BUDGET_MS = 8000;
/** Each Photon call gets at most this much of the budget. */
const PHOTON_TIMEOUT_MS = 2000;
/** One query variant: all its sources, Photon in parallel with VietMap → Goong (review #92). */
const VARIANT_TIMEOUT_MS = 2500;
/** VietMap's window in a variant (search + place) (review #92). */
const VIETMAP_WINDOW_MS = 1200;
/** Goong's own window, opened when its turn comes: never only VietMap's leftovers. */
const GOONG_WINDOW_MS = 1000;
/** Photon (free, public, fair use) is sent only if VietMap / Goong are not sure by then;
 *  sent this late it still has its full 2 s inside the variant's 2.5 s (review #92). */
const PHOTON_HEDGE_MS = 500;

type Deadline = {
  signal: (capMs?: number) => AbortSignal | null;
  /** Milliseconds left. */
  left: () => number;
};
/** A share of `budget` that also ends after `ms`. */
function within(budget: Deadline, ms: number): Deadline {
  const end = Date.now() + ms;
  return {
    signal: (capMs = Infinity) => budget.signal(Math.min(capMs, end - Date.now())),
    left: () => Math.min(budget.left(), end - Date.now()),
  };
}
/** `budget`, but every signal also aborts once `stop` does (review #92). */
function until(budget: Deadline, stop: AbortSignal): Deadline {
  return {
    signal: (capMs) => {
      const s = budget.signal(capMs);
      return s && AbortSignal.any([s, stop]);
    },
    left: () => (stop.aborted ? 0 : budget.left()),
  };
}
function deadline(ms: number): Deadline {
  const end = Date.now() + ms;
  return {
    /** A signal for what is left (capped), or null when the budget is spent. */
    signal: (capMs = Infinity) => {
      const left = Math.min(end - Date.now(), capMs);
      return left < 200 ? null : AbortSignal.timeout(left);
    },
    left: () => end - Date.now(),
  };
}

/**
 * Photon search from the Worker. null = NOT answered (error, timeout, budget spent) —
 * kept apart from a real "nothing here" [] so an outage is never cached (PR #60 review).
 */
async function photonPlaces(query: string, budget: Deadline): Promise<Place[] | null> {
  const signal = budget.signal(PHOTON_TIMEOUT_MS);
  if (!signal) return null;
  try {
    const res = await fetch(photonSearchUrl(query), { signal });
    // Only a 400 (this query text is bad) is a final "nothing here" — else that link
    // could never be cached. Any other refusal (5xx, 429, a 403 block, 404…) is "not
    // answered": never cached as a miss (PR #60 review).
    if (!res.ok) return res.status === 400 ? [] : null;
    return placesFromPhoton(await res.json());
  } catch {
    return null;
  }
}

/** `own` when the union of the variant's results agrees on one place too, else null. */
const agreed = (own: Place | null, all: Place | null) => (own && all ? own : null);

/** Points this close are one spot: when judging "sure" whatever their names — two sources
 *  spell one shop differently ("Cà Phê Tùng" / "Tung Cafe") or place it 10–20 m apart, and
 *  a chain's other branch is never this close — and, for suggestions, when their names
 *  agree (isTwin: two different shops in one building stay pickable) (review #92). */
const SAME_SPOT_M = 30;

/** The same place twice: the same point (5 decimals); or within SAME_SPOT_M, by distance —
 *  not rounded cells, which split two points either side of a boundary: VietMap / Goong and
 *  Photon place one spot a few metres apart (review #92) — with one name holding the
 *  other's whole words, or one of them only an address (VietMap's place with no name). */
const isTwin = (k: Place, p: Place) =>
  (k.lat.toFixed(5) === p.lat.toFixed(5) && k.lng.toFixed(5) === p.lng.toFixed(5)) ||
  (metresApart(k, p) <= SAME_SPOT_M &&
    (hasWords(fold(k.name), fold(p.name)) ||
      hasWords(fold(p.name), fold(k.name)) ||
      k.name === k.address ||
      p.name === p.address));

/** Each spot once: one place from two sources is never "two places fit" (review #92). Of
 *  two points that close, the one named like the link is kept: a neighbour in the same
 *  building never hides the place itself. */
function onePerPlace(q: ReturnType<typeof splitMapsQuery>, list: Place[]): Place[] {
  const kept: Place[] = [];
  for (const p of list) {
    const i = kept.findIndex((k) => metresApart(k, p) <= SAME_SPOT_M);
    if (i < 0) kept.push(p);
    else if (!sameName(q, kept[i]!) && sameName(q, p)) kept[i] = p;
  }
  return kept;
}

/** Resolves once `signal` aborts. */
const aborted = (signal: AbortSignal) =>
  new Promise<void>((resolve) =>
    signal.aborted ? resolve() : signal.addEventListener('abort', () => resolve(), { once: true }),
  );

/**
 * Sure from a source that gives its top hit ALONE (VietMap): the matcher's "two places fit →
 * not sure" can never fire there, so more is asked of it (review #92). No street in the link
 * → never sure (a chain's other branches cannot be ruled out). With a street → it must also
 * carry the link's NAME: "on the link's street" alone may be the street itself or another
 * shop on it.
 */
function topHitMatch(
  q: ReturnType<typeof splitMapsQuery>,
  hits: Place[],
  /** Everything found so far in the variant: another source's branch still blocks it. */
  all: Place[] = hits,
): Place | null {
  if (!q.street) return null;
  const hit = confidentMatch(q, hits);
  return hit && sameName(q, hit) && confidentMatch(q, onePerPlace(q, all)) ? hit : null;
}

/**
 * Issue #2: a Google Maps URL with a name/address but no coordinates. The geocoders
 * (VietMap → Goong → Photon, issue #91) are asked the address (number street, town), then
 * name + town, then name, stopping at the first confident hit (mapsQuery.ts). Confident →
 * `place` (Google's name and address, the geocoder's point); otherwise the RELEVANT results
 * as `candidates` (issue #59: never other places that merely share a town), plus the link's
 * `address` so the app can say what it could not find. Coordinates in the URL → nothing to
 * do here (the client parses them). `complete` = Photon, the last resort, answered every
 * variant it was asked (no outage, timeout or spent budget), so "no candidates" is a real
 * answer (only then is it cached). VietMap / Goong going unanswered or refusing (no key,
 * quota) does not count against it: Photon still answered. `degraded` = VietMap or Goong
 * was busy (quota, Trial) or unanswered: a better answer may come later, so the caller
 * keeps a non-sure answer a day, not 30 — a sure one is final (review #92). `stop` ends the search early (the
 * page's own pin won): no new request, a billed one least of all (review #92).
 */
async function locateByText(
  url: string,
  budget: Deadline,
  env: Bindings & { defer?: (p: Promise<unknown>) => void },
  stop: AbortSignal,
  /** Settles once the page step is done: VietMap / Goong wait for it — a pin there makes
   *  their billed requests pointless (stop then aborts). Photon, free, runs at once. */
  pageDone: Promise<unknown> = Promise.resolve(),
): Promise<{
  found: Omit<Extract<GeoResolveResponse, { url: string }>, 'url'>;
  complete: boolean;
  degraded?: boolean;
  hit?: Place;
}> {
  if (parseGoogleMapsUrl(url)) return { found: {}, complete: true };
  const text = mapsTextQuery(url);
  if (!text) return { found: {}, complete: true };
  budget = until(budget, stop);
  const q = splitMapsQuery(text);
  const byName: Place[] = [];
  const byStreet: Place[] = [];
  let complete = true;
  let degraded = false;
  // Goong is billed: asked once per paste, on the first name variant, and only when
  // VietMap was not sure there (review #92). A busy or unanswered provider (cap, refused key,
  // quota table, outage) is not asked again in the same paste: no more D1 writes, refused
  // requests or windows spent waiting on a source that is down. One only short of time
  // ('late') is asked again on the next variant.
  let goongAsked = false;
  let vietmapBusy = false;
  let pageSettled = false;
  void pageDone.then(() => (pageSettled = true));
  const towns = linkTowns(q);
  const inLinkTown = (p: Place) =>
    towns.some((t) => hasWords(fold(`${p.name} ${p.address ?? ''}`), t));
  for (const v of queryVariants(q)) {
    // Cheapest and most trusted first; a provider that is skipped (no key, quota) or not
    // answered just passes the query on. Photon is the last resort (issue #91).
    const share = within(budget, VARIANT_TIMEOUT_MS);
    // Photon, the free public last resort, is hedged: sent after PHOTON_HEDGE_MS if VietMap /
    // Goong are not sure by then (at once when its turn comes sooner), so it still has its
    // full 2 s in the variant — and aborted as soon as its answer is not needed (review #92).
    const photonStop = new AbortController();
    let photonWait: Promise<Place[] | null> | undefined;
    let photonGot: Place[] | null = null; // Photon's answer, once in
    let photonIn!: (answer: Place[] | null) => void;
    const photonSettled = new Promise<Place[] | null>((resolve) => (photonIn = resolve));
    const startPhoton = () =>
      (photonWait ??= photonPlaces(v.text, until(share, photonStop.signal)).then((answer) => {
        photonGot = answer;
        photonIn(answer);
        return answer;
      }));
    const hedge = setTimeout(startPhoton, PHOTON_HEDGE_MS);
    // VietMap / Goong are cut short once Photon is sure first (review #92).
    const vnStop = new AbortController();
    let vnShare = until(share, vnStop.signal);
    // Billed sources start once the page has answered without a pin (review #92); one not
    // set up (no key) answers 'skip' at once, never held up. Their 2.5 s opens then: a slow
    // page never leaves VietMap too little time on the address variant.
    const billedOpen = async (key?: string) => {
      if (!key || !env.DB || pageSettled) return;
      await Promise.race([pageDone, aborted(AbortSignal.any([stop, vnStop.signal]))]);
      vnShare = until(within(budget, VARIANT_TIMEOUT_MS), vnStop.signal);
    };
    // No town in the link: no source can be sure (confidentMatch needs a town), so the
    // billed Goong request could only add suggestions VietMap / Photon give too (PR #96).
    const askGoong = v.kind === 'name' && !goongAsked && towns.length > 0;
    // `strict`: a source whose answer is a lone hit, where "two branches fit" can never show
    // — VietMap always (its top hit only), Goong when it gives one result in the link's town
    // (review #92).
    const sources: {
      ask: (t: string) => Promise<Answer>;
      strict?: (answer: Place[]) => boolean;
      onFail?: () => void;
      last?: true;
    }[] = [
      ...(vietmapBusy
        ? []
        : [
            {
              ask: async (t: string) => {
                await billedOpen(env.VIETMAP_API_KEY);
                // Its window opens with the signal — after the quota write, so a slow D1 never
                // eats it (as Goong's below); before that, what it would get (PR #96 review).
                let vietmapTime: Deadline | undefined;
                return vietmapPlaces(t, env, {
                  left: () => (vietmapTime ?? within(vnShare, VIETMAP_WINDOW_MS)).left(),
                  signal: () => (vietmapTime = within(vnShare, VIETMAP_WINDOW_MS)).signal(),
                });
              },
              strict: () => true,
              onFail: () => {
                vietmapBusy = true;
              },
            },
          ]),
      ...(askGoong
        ? [
            {
              ask: async (t: string) => {
                await billedOpen(env.GOONG_API_KEY);
                // Its own window, opened when the request is about to go out — after the quota
                // writes, so a slow D1 never eats it; before that, what it would get (review #92).
                let goongTime: Deadline | undefined;
                return goongPlaces(t, env, {
                  left: () => (goongTime ?? within(vnShare, GOONG_WINDOW_MS)).left(),
                  signal: () => {
                    goongTime = within(vnShare, GOONG_WINDOW_MS);
                    // "Asked" once a request really goes out (not with a signal aborted already).
                    const signal = goongTime.signal();
                    if (signal && !signal.aborted) goongAsked = true;
                    return signal;
                  },
                });
              },
              // Results in other towns rule out no branch here: only the town's count.
              // Intended trade-off: a lone hit in town cannot show a second branch, so it is
              // held to topHitMatch (street + name) like VietMap; with 2+ in town, the others
              // are seen and confidentMatch can rule them out (review #92, kept in PR #96).
              strict: (answer: Place[]) => answer.filter(inLinkTown).length <= 1,
              onFail: () => {
                goongAsked = true;
              },
            },
          ]
        : []),
      {
        ask: () => {
          clearTimeout(hedge);
          return startPhoton();
        },
        last: true,
      },
    ];
    const found: Place[] = [];
    let sure: Place | null = null;
    // Sure needs THIS source's own match (a strict source's lone hit never becomes sure
    // through another's turn), and none of what the variant found so far may disagree:
    // a branch another source returned still makes it "not sure" (review #92).
    const judge = (answer: Place[], strict = false, all = found) =>
      v.kind === 'name'
        ? strict
          ? topHitMatch(q, answer, all)
          : agreed(confidentMatch(q, answer), confidentMatch(q, onePerPlace(q, all)))
        : v.kind === 'address'
          ? addressMatch(q, answer)
          : null;
    const photonSure = (answer: Place[] | null) => {
      const at = answer && judge(answer, false, [...found, ...answer]);
      return at ? { answer, at } : null;
    };
    try {
      for (const source of sources) {
        if (stop.aborted) return { found: {}, complete: true };
        // Photon already in and sure: the next billed source is not even asked (review #92).
        // Not on the address variant: VietMap, best with addresses, is waited for there.
        const ready = source.last || v.kind === 'address' ? null : photonSure(photonGot);
        if (ready) {
          found.push(...ready.answer);
          sure = ready.at;
          break;
        }
        const pending = source.ask(v.text);
        // Photon (hedged) may be in and sure while VietMap / Goong still wait: taken at once,
        // the billed request cut short — never kept waiting up to their windows (review #92).
        const early =
          source.last || v.kind === 'address'
            ? null
            : await Promise.race([pending.then(() => null), photonSettled.then(photonSure)]);
        if (early) {
          vnStop.abort();
          await pending; // a reservation never sent is given back before we go on
          found.push(...early.answer);
          sure = early.at;
          break;
        }
        const answer = await pending;
        if (answer === 'skip') continue;
        // Only the last resort going unanswered makes the run partial: a VietMap [] must not
        // hide a Photon outage, but a slow VietMap / Goong is no outage while Photon still
        // answers — the run is as complete as before #91 (review #92).
        if (answer === null || answer === 'busy' || answer === 'late') {
          // Late (no time) counts too: that source was not consulted, so a better answer may
          // come — kept a day (decided in review round 6). But only a refusal or an outage
          // drops it for the paste: a later variant has its own window (review #92).
          if (answer !== 'late') source.onFail?.();
          if (source.last) complete = false;
          else degraded = true;
          continue;
        }
        found.push(...answer);
        // Photon's answer already in counts too: its second branch still blocks (review #92).
        const all = source.last || !photonGot ? found : [...found, ...photonGot];
        sure = judge(answer, source.strict?.(answer), all);
        if (sure) break;
      }
    } finally {
      clearTimeout(hedge);
      photonStop.abort(); // its answer is in, or no longer needed
      vnStop.abort();
    }
    (v.kind === 'name' ? byName : byStreet).push(...found);
    if (sure) {
      return {
        found: {
          query: q.name,
          place: { name: q.name, lat: sure.lat, lng: sure.lng, address: q.address || sure.address },
        },
        // A sure answer is final and kept 30 days even when VietMap / Goong were busy or down
        // on that run (review #92, round 4): the caller ignores `degraded` for a place. It is
        // still reported, for when a lone page pin turns this answer into suggestions (PR #96).
        complete: true,
        degraded,
        // The geocoder's own hit (its name and address), to offer it apart from the page pin.
        hit: sure,
      };
    }
  }
  const kept: Place[] = [];
  const lists: Place[][] = [];
  const relevant = (list: Place[]) => {
    const out: Place[] = [];
    lists.push(out);
    for (const p of list) {
      if (!isRelevant(q, p)) continue;
      // One spot from two sources is offered once — but two different shops in one
      // building both stay pickable (review #92).
      const i = kept.findIndex((k) => isTwin(k, p));
      if (i < 0) {
        kept.push(p);
        out.push(p);
        continue;
      }
      // Offered by its name, not by an address-only twin (VietMap's place with no name).
      const k = kept[i]!;
      if (k.name === k.address && p.name !== p.address) {
        kept[i] = p;
        for (const l of lists) if (l.includes(k)) l[l.indexOf(k)] = p;
      }
    }
    return out;
  };
  const names = relevant(byName);
  const streets = relevant(byStreet);
  // Name matches first, but the address query's best hit (issue #59: "pin it near the
  // street") always keeps a slot — never cut off by a chain's many branches (PR #60 review).
  const candidates = [...names.slice(0, streets.length > 0 ? 4 : 5), ...streets].slice(0, 5);
  return {
    found: { query: q.name, address: q.address, candidates },
    complete,
    degraded,
  };
}

/** A link's answer never changes (a short link points at one place): cached for 30 days. */
const RESOLVE_CACHE_TTL_S = 30 * 24 * 60 * 60;
/** "Not found" (every source asked answered, nothing relevant) is kept one day only: the data may grow. */
const RESOLVE_MISS_TTL_S = 24 * 60 * 60;
/** Suggestions from a run where some query went unanswered: only until the geocoders recover. */
const RESOLVE_PARTIAL_TTL_S = 10 * 60;
/**
 * BUMP THIS whenever the matching rules change (mapsQuery.ts, locateByText): answers are
 * kept 30 days, and an old — possibly wrong — "sure" place would otherwise keep coming
 * back after the fix is deployed (second review of PR #31).
 */
// v5: VietMap and Goong answer before Photon (issue #91); an older answer may be worse.
// v6: a lone page pin without the place's id is a suggestion, no longer the place (PR #96).
// v7: a sure text answer far from a lone page pin is a suggestion; the page id is matched
// ignoring case (PR #96).
const RESOLVE_CACHE_VERSION = 'v7';
const resolveCacheKey = (url: string) =>
  new Request(`https://geo-resolve.invalid/${RESOLVE_CACHE_VERSION}?u=${encodeURIComponent(url)}`);

app.get('/geo/resolve', async (c) => {
  const parsed = resolveQuery.safeParse({ url: c.req.query('url') });
  if (!parsed.success) return c.json<GeoResolveResponse>({ error: 'Invalid short link' }, 400);
  const input = parsed.data.url;
  const cache = typeof caches === 'undefined' ? undefined : caches.default;
  const key = resolveCacheKey(input);
  const hit = await cache?.match(key);
  if (hit) return c.json<GeoResolveResponse>(await hit.json());

  const budget = deadline(RESOLVE_BUDGET_MS);
  const url = isGoogleMapsUrl(input) ? input : await followShortLink(input, budget);
  if (!url) return c.json<GeoResolveResponse>({ error: 'Could not resolve link' }, 422);
  // A link that names the place and whose page carries its pin: that pin is the answer.
  // The page and the text search run side by side, not one after the other: Google often
  // refuses or stalls a Worker, and its 2 s must not come out of the text queries' share
  // of the budget (review phase-9). The text answer is used only when the page has no pin.
  // Any throw left in the page step is a miss, never a 500 (review phase-9).
  const pageWait = parseGoogleMapsUrl(url)
    ? Promise.resolve(null)
    : placeFromPage(url, budget).catch((): typeof PAGE_UNANSWERED => PAGE_UNANSWERED);
  const defer = (p: Promise<unknown>) => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      void p.catch(() => {}); // no execution context (tests)
    }
  };
  // The page's pin wins → the text search stops: no more VietMap Trial or billed Goong
  // requests for an answer nobody uses (review #92).
  const stopText = new AbortController();
  // The page's answer opens (or stops) the billed sources: VietMap / Goong are never sent
  // for a link whose page has the pin (review #92).
  const pageDone = pageWait.then((p) => {
    if (p && p !== PAGE_UNANSWERED && p.sure) stopText.abort();
  });
  // Caught at once: it may fail while the page is still awaited (no handler yet → an
  // unhandled rejection, a 500). A failure is an unanswered search: never cached (PR #96 review).
  const textWait = locateByText(url, budget, { ...c.env, defer }, stopText.signal, pageDone).catch(
    (err: unknown): Awaited<ReturnType<typeof locateByText>> => {
      console.error('geo text search failed', err);
      // The link's name and no suggestions: the app says "try again", not "this link has no
      // name" — and an empty partial answer is never cached (PR #96 review).
      const text = mapsTextQuery(url);
      if (!text) return { found: {}, complete: false };
      const q = splitMapsQuery(text);
      return { found: { query: q.name, address: q.address, candidates: [] }, complete: false };
    },
  );
  const page = await pageWait;
  const pagePin = page === PAGE_UNANSWERED ? null : page;
  if (pagePin?.sure) {
    stopText.abort();
    defer(textWait); // let it wind down (its quota refunds) after the response
  }
  const { found, complete, degraded } = pagePin?.sure
    ? { found: { place: pagePin.place }, complete: true, degraded: false }
    : pagePin
      ? withLonePin(pagePin.place, await textWait)
      : await textWait;
  // `partial`: some geocoder query went unanswered (outage, spent budget). With nothing
  // found, the app then says "try again" instead of "this place cannot be located".
  const body: GeoResolveResponse = { url, ...found, ...(complete ? {} : { partial: true }) };
  // Only answers worth keeping. A full answer: 30 days, or one day for a real "nothing
  // relevant" (OSM may add it). Some query unanswered (outage, spent budget): suggestions
  // already found are kept 10 minutes — repeated pastes during the outage stay fast, and
  // soon after it the query that was skipped (maybe the exact place) runs again — but an
  // empty one is an outage, retried next time (PR #60 review).
  const miss = (found.candidates?.length ?? 1) === 0;
  if (cache && (complete || !miss)) {
    // A text guess made while the page went unanswered: one day, so the exact pin gets
    // another try soon (review phase-9). Same when VietMap / Goong were busy or did not
    // answer: tomorrow they may find the place (review #92).
    // A sure place is final (30 days) even when the page went unanswered: Google often
    // refuses a Worker, and a daily re-run would spend VietMap / Goong quota on the same
    // answer (PR #96 review, decided by the owner). Misses stay short, and so do suggestions
    // made while the page went unanswered or a source was busy; complete suggestions (a lone
    // page pin, with or without text answers) are kept 30 days like a place.
    const short = !found.place && (miss || page === PAGE_UNANSWERED || !!degraded);
    const ttl = !complete
      ? RESOLVE_PARTIAL_TTL_S
      : short
        ? RESOLVE_MISS_TTL_S
        : RESOLVE_CACHE_TTL_S;
    const put = cache.put(
      key,
      new Response(JSON.stringify(body), {
        headers: {
          'content-type': 'application/json',
          'cache-control': `public, max-age=${ttl}`,
        },
      }),
    );
    try {
      c.executionCtx.waitUntil(put);
    } catch {
      await put; // no execution context (tests)
    }
  }
  return c.json<GeoResolveResponse>(body);
});

app.notFound((c) => c.json({ error: 'Not found' }, 404));

app.onError((err, c) => {
  console.error('unhandled error', err);
  return c.json({ error: 'Internal error' }, 500);
});

export default app;
