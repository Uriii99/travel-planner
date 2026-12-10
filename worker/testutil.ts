import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { setPasswordIterationsForTests } from './auth/password';

// Tests only: 600k PBKDF2 rounds per login made every auth test slow on a busy machine.
// Hashes store their own count, so verification still works; production code never runs this.
setPasswordIterationsForTests(1_000);

/**
 * Test double for the D1 binding backed by real SQLite (node:sqlite), with the actual
 * migrations applied — so integration tests exercise the real SQL, not a re-imagination.
 */
export function fakeD1(): D1Database {
  const db = new DatabaseSync(':memory:');
  const dir = join(import.meta.dirname, '..', 'migrations');
  for (const file of readdirSync(dir).sort()) {
    if (file.endsWith('.sql')) db.exec(readFileSync(join(dir, file), 'utf8'));
  }
  const wrap = (sql: string) => {
    const stmt = () => db.prepare(sql);
    const bound = (...params: unknown[]) => ({
      first: async <T>() => (stmt().get(...(params as never[])) as T) ?? null,
      all: async () => ({ results: stmt().all(...(params as never[])) }),
      run: async () => {
        const r = stmt().run(...(params as never[]));
        return { success: true, meta: { changes: Number(r.changes) } };
      },
    });
    return Object.assign(
      { bind: bound },
      {
        first: async <T>() => (stmt().get() as T) ?? null,
        all: async () => ({ results: stmt().all() }),
        run: async () => {
          const r = stmt().run();
          return { success: true, meta: { changes: Number(r.changes) } };
        },
      },
    );
  };
  /** D1's batch runs its statements as ONE transaction: all or nothing. */
  const batch = async (stmts: { run: () => Promise<unknown> }[]) => {
    db.exec('BEGIN');
    try {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      db.exec('COMMIT');
      return out;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  };
  return { prepare: wrap, batch } as unknown as D1Database;
}

export type TestSecrets = {
  INVITE_CODE: string;
  SESSION_SECRET: string;
  RESET_CODE?: string;
  LEGACY_OWNER_USERNAME?: string;
};

/** Env with a real database and test secrets. */
export function testEnv(secrets: Partial<TestSecrets> = {}): Env {
  return {
    DB: fakeD1(),
    INVITE_CODE: secrets.INVITE_CODE ?? 'test-invite-code',
    RESET_CODE: secrets.RESET_CODE ?? 'test-reset-code',
    LEGACY_OWNER_USERNAME: secrets.LEGACY_OWNER_USERNAME,
    SESSION_SECRET: secrets.SESSION_SECRET ?? 'test-session-secret-32-bytes-long!',
  } as unknown as Env;
}
