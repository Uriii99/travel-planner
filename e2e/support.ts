import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

/** Signed-in state of the E2E user (playwright.config.ts `storageState`). */
export const AUTH_FILE = 'e2e/.auth/user.json';
/** Who the setup created — read by the cleanup teardown. Gitignored with e2e/.auth/. */
export const USER_FILE = 'e2e/.auth/e2e-user.json';

/**
 * One value from the local .dev.vars (written by scripts/gen-dev-vars.mjs). Read at run
 * time only — never logged, never part of a report or an assertion message.
 */
export function devVar(name: string): string {
  const text = readFileSync('.dev.vars', 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq > 0 && line.slice(0, eq).trim() === name) {
      return line
        .slice(eq + 1)
        .trim()
        .replace(/^"(.*)"$/, '$1');
    }
  }
  throw new Error(`${name} is missing from .dev.vars — run: node scripts/gen-dev-vars.mjs`);
}

/**
 * Console errors on a page, minus the one expected network line: GET /api/auth/me is 401
 * for a visitor who is not signed in (the app reads that as "show the login screen").
 */
export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const expected401 = msg.text().includes('401') && msg.location().url.includes('/api/auth/me');
    if (!expected401) errors.push(`${msg.text()} @ ${msg.location().url}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

/** The E2E user written by auth.setup.ts. */
export function e2eUser(): { username: string; password: string } {
  return JSON.parse(readFileSync(USER_FILE, 'utf8')) as { username: string; password: string };
}

/**
 * Click something that makes the app reload the whole page (sign in, sign out, register)
 * and wait for that reload to finish. The app renders the destination screen once on the
 * OLD page before `location.reload()` runs (`enterSession`/`logout` set the store first),
 * so a test that only waits for destination elements can race ahead of the navigation —
 * and the next `page.evaluate` hits an execution context the reload just destroyed
 * (the CI flake in login.spec.ts). `waitForEvent('load')` is non-deprecated and wrapped in
 * `Promise.all` before the click so the reload cannot race past it and a failed click does
 * not leave a dangling listener promise.
 */
export async function clickAndReload(page: Page, click: () => Promise<void>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), click()]);
}

/** Short random suffix for names that must not collide between runs. */
export const uniq = () => Math.random().toString(36).slice(2, 8);
