/**
 * Password hashing with PBKDF2-SHA256 (Web Crypto — runs in both workerd and Node).
 * Format: `pbkdf2-sha256-c100k$<iterations>$<salt-b64>$<hash-b64>` — the c100k prefix marks
 * the workerd-chained construction (100k-round segments, see below) so no standard PBKDF2
 * tool ever misreads it as one vanilla PBKDF2 call. The legacy unmarked prefix is still
 * accepted when verifying. Parameters travel with the hash and can be raised later.
 */
export const PBKDF2_ITERATIONS = 600_000;
/** Work factor for new hashes. Tests lower it through setPasswordIterationsForTests; the
 *  stored hash carries its own count, so verification is unaffected. Production never calls it. */
let defaultIterations = PBKDF2_ITERATIONS;
export function setPasswordIterationsForTests(n: number): void {
  // Refused outside Vitest: production code that called it by mistake would otherwise store
  // weak hashes that every later login accepts (review phase-9).
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  if (!env?.VITEST) throw new Error('setPasswordIterationsForTests is for tests only');
  defaultIterations = n;
}
export const MIN_PASSWORD_LENGTH = 12;
const KEY_LENGTH = 32; // bytes of derived key

export const b64encode = (bytes: ArrayBuffer | Uint8Array): string => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s);
};
const b64decode = (s: string): Uint8Array => {
  const bin = atob(s);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
};

/**
 * workerd caps a single deriveBits call at 100,000 iterations (production hard limit on
 * every plan — the platform can't interrupt BoringSSL mid-loop). Higher counts are split
 * into chained rounds: each round's output becomes the next round's password input, so the
 * total work factor still equals `iterations` and raising it later stays a format change.
 * Counts within the cap run as a single standard PBKDF2 round.
 */
const MAX_ROUND_ITERATIONS = 100_000;

async function pbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<ArrayBuffer> {
  let input: Uint8Array<ArrayBuffer> | Uint8Array = new TextEncoder().encode(password);
  let remaining = iterations;
  let result: ArrayBuffer = new ArrayBuffer(0);
  while (remaining > 0) {
    const roundIterations = Math.min(remaining, MAX_ROUND_ITERATIONS);
    const key = await crypto.subtle.importKey('raw', input, 'PBKDF2', false, ['deriveBits']);
    result = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: roundIterations },
      key,
      KEY_LENGTH * 8,
    );
    input = new Uint8Array(result);
    remaining -= roundIterations;
  }
  return result;
}

/** Hash a password with a fresh random salt. Throws when the password is too short. */
export async function hashPassword(
  password: string,
  iterations = defaultIterations,
): Promise<string> {
  if (!password || password.length < MIN_PASSWORD_LENGTH)
    throw new Error(`Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await pbkdf2(password, salt, iterations);
  return `pbkdf2-sha256-c100k$${iterations}$${b64encode(salt)}$${b64encode(derived)}`;
}

/** Constant-time comparison of equal-length byte arrays (length-independent loop). */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const len = Math.max(a.length, b.length, 1);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < len; i++) diff |= (a[i % a.length] ?? 0) ^ (b[i % b.length] ?? 0);
  return diff === 0;
}

/**
 * Verify a password against a stored hash. Accepts both the legacy `pbkdf2-sha256` prefix
 * and the honest `pbkdf2-sha256-c100k` one — the construction is identical either way.
 * Returns false for malformed hashes, unknown formats or mismatched passwords — callers
 * cannot tell which (on purpose).
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const parts = stored.split('$');
    if (parts.length !== 4 || (parts[0] !== 'pbkdf2-sha256' && parts[0] !== 'pbkdf2-sha256-c100k'))
      return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > 10_000_000) return false;
    const salt = b64decode(parts[2]!);
    const expected = b64decode(parts[3]!);
    if (salt.length !== 16 || expected.length !== KEY_LENGTH) return false;
    const derived = new Uint8Array(await pbkdf2(password, salt, iterations));
    return constantTimeEqual(derived, expected);
  } catch {
    return false;
  }
}
