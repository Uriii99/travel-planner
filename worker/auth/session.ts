import { b64encode, constantTimeEqual } from './password';

/**
 * Session tokens: `<b64(payload-json)>.<hmac-b64>`, signed with SESSION_SECRET.
 * Issue #44: every token names a row in the D1 `sessions` table (`sid`); the middleware
 * checks that row on each request, so "Thoát" deletes it and the cookie dies server-side
 * even if someone kept a copy. The row also carries the session's absolute expiry
 * (SESSION_MAX_MS) — sliding renewal can never push a session past it.
 * The payload carries { sid, userId, username, tv, exp } — tv is the user's token_version,
 * checked against D1 on every request so a password change (or "Thoát trên các thiết bị
 * khác") kills all sessions instantly — plus `rm: false` for a session the user chose NOT
 * to remember on this device (S2): its cookie has no Max-Age, and every renewal must keep
 * it that way. Tokens without `rm` (all issued before S2) count as remembered.
 * Sessions live only in the cookie, so rotating SESSION_SECRET revokes every session
 * at once — that is the documented break-glass procedure.
 */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
/** Absolute lifetime of one sign-in, renewals included (ROADMAP S4, issue #44). */
export const SESSION_MAX_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export type SessionUser = {
  /** Row id in the `sessions` table — the handle that logout revokes. */
  sid: string;
  userId: string;
  username: string;
  tv: number;
  exp?: number;
  /** false = "Ghi nhớ trên máy này" was unticked (S2). Absent / true = remembered. */
  rm?: boolean;
};

const b64encodeText = (text: string): string => b64encode(new TextEncoder().encode(text));

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function sign(payload: string, secret: string): Promise<string> {
  const sig = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    new TextEncoder().encode(payload),
  );
  return b64encode(sig);
}

/** Issue a token valid for SESSION_TTL_MS from `now`, but never past `notAfter` (the
 *  session row's absolute expiry). */
export async function createSessionToken(
  secret: string,
  user: SessionUser,
  now = Date.now(),
  notAfter = Number.POSITIVE_INFINITY,
): Promise<string> {
  const payload = b64encodeText(
    JSON.stringify({
      sid: user.sid,
      userId: user.userId,
      username: user.username,
      tv: user.tv,
      exp: Math.min(now + SESSION_TTL_MS, notAfter),
      // Only the non-default is written: remembered tokens stay byte-identical to before.
      ...(user.rm === false ? { rm: false } : {}),
    }),
  );
  return `${payload}.${await sign(payload, secret)}`;
}

/**
 * Validate a token: right shape, signature matches under the secret, not expired.
 * Returns the session user or null — every failure is the same null, no oracle.
 */
export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const dot = token.indexOf('.');
    if (dot < 1) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expected = await sign(payload, secret);
    if (sig.length !== expected.length) return null;
    if (!constantTimeEqual(new TextEncoder().encode(sig), new TextEncoder().encode(expected)))
      return null;
    const parsed: unknown = JSON.parse(atob(payload));
    if (!parsed || typeof parsed !== 'object') return null;
    const p = parsed as Record<string, unknown>;
    if (
      typeof p.sid !== 'string' ||
      typeof p.userId !== 'string' ||
      typeof p.username !== 'string' ||
      typeof p.tv !== 'number' ||
      typeof p.exp !== 'number' ||
      p.exp < now
    )
      return null;
    return {
      sid: p.sid,
      userId: p.userId,
      username: p.username,
      tv: p.tv,
      exp: p.exp,
      rm: p.rm !== false,
    };
  } catch {
    return null;
  }
}
