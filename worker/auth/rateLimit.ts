/**
 * D1-backed auth rate limiting. Every attempt (success or failure) atomically increments
 * the counter BEFORE any decision — a single upsert with no read-modify-write race, so
 * parallel requests can't slip past the limit. A successful login clears the counters.
 * Windows are anchored at the first attempt: the counter resets when the window expires.
 *
 * Two budgets share every auth endpoint:
 *  - per-IP       20 attempts / 15 min  (family members often share one NAT address)
 *  - per-username  5 attempts / 15 min  (the actual brute-force wall)
 * There is deliberately NO global lockout: 20 junk requests must never lock the whole
 * family out (the previous global key did exactly that).
 *
 * The same table also counts in-app reports (issue #99): 5 per user per hour, key
 * `feedback:<userId>`. The sweep keeps those rows for their full hour.
 */
import { FEEDBACK_LIMIT, FEEDBACK_WINDOW_MS } from '../../src/types/feedbackSchema';

export { FEEDBACK_LIMIT, FEEDBACK_WINDOW_MS };

export type D1Like = {
  prepare(sql: string): {
    bind(...params: unknown[]): {
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
};

export const IP_WINDOW_MS = 15 * 60 * 1000;
export const IP_LIMIT = 20;
export const USER_WINDOW_MS = 15 * 60 * 1000;
export const USER_LIMIT = 5;
const MAX_WINDOW_MS = Math.max(IP_WINDOW_MS, USER_WINDOW_MS);
export const feedbackKey = (userId: string) => `feedback:${userId}`;

/**
 * Atomically count one attempt for `key` and return the count inside the current window.
 * The upsert is a single SQL statement — the CASE arms start a fresh window when the
 * previous one expired, otherwise increment. SQLite executes it as one step, so concurrent
 * requests serialize on the row lock instead of racing a read-then-write.
 */
export async function hit(db: D1Like, key: string, windowMs: number, now: number): Promise<number> {
  const row = await db
    .prepare(
      `INSERT INTO login_attempts (key, window_start, failures) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET
         failures = CASE WHEN ? - window_start >= ? THEN 1 ELSE failures + 1 END,
         window_start = CASE WHEN ? - window_start >= ? THEN ? ELSE window_start END
       RETURNING failures`,
    )
    .bind(key, now, now, windowMs, now, windowMs, now)
    .first<{ failures: number }>();
  return row?.failures ?? 1;
}

/** Take back one count for `key` — an attempt that did not happen through no fault of the
 *  caller (a report GitHub refused, issue #99 review). `countedAt` is the `now` given to
 *  hit(): a window opened after it (the hour rolled over meanwhile) is left alone. Never
 *  goes below zero. */
export async function unhit(db: D1Like, key: string, countedAt: number): Promise<void> {
  await db
    .prepare(
      'UPDATE login_attempts SET failures = failures - 1 WHERE key = ? AND failures > 0 AND window_start <= ?',
    )
    .bind(key, countedAt)
    .run();
}

/** True when the key may still try: the first `limit` attempts pass, the next are blocked. */
export const withinLimit = (count: number, limit: number): boolean => count <= limit;

/**
 * Per-username budget key, case-INSENSITIVE on purpose: usernames are case-sensitive
 * (issue #34), but "Alice", "alice", "ALICE" must share one budget — otherwise changing
 * the case would buy 5 more guesses each time.
 */
const userKey = (username: string) => `user:${username.toLowerCase()}`;

/**
 * Count one auth attempt against both the IP and username budgets.
 * Returns true when either budget is exhausted (caller responds 429).
 * Also sweeps rows whose window has expired so the table can't grow forever.
 */
export async function hitAuthKeys(
  db: D1Like,
  ip: string,
  username: string,
  now: number,
): Promise<boolean> {
  const [ipCount, userCount] = await Promise.all([
    hit(db, `ip:${ip}`, IP_WINDOW_MS, now),
    hit(db, userKey(username), USER_WINDOW_MS, now),
    sweepExpired(db, now),
  ]);
  return !(withinLimit(ipCount, IP_LIMIT) && withinLimit(userCount, USER_LIMIT));
}

/** Delete rows whose window has fully expired — they can never influence a decision again.
 *  Report counters live an hour, so they are only swept after theirs (issue #99). */
export async function sweepExpired(db: D1Like, now: number): Promise<void> {
  await db
    .prepare(
      "DELETE FROM login_attempts WHERE window_start < ? AND (key NOT LIKE 'feedback:%' OR window_start < ?)",
    )
    .bind(now - MAX_WINDOW_MS, now - FEEDBACK_WINDOW_MS)
    .run();
}

/** Reset both counters after a successful login. */
export async function clearAuthKeys(db: D1Like, ip: string, username: string): Promise<void> {
  await db
    .prepare('DELETE FROM login_attempts WHERE key IN (?, ?)')
    .bind(`ip:${ip}`, userKey(username))
    .run();
}
