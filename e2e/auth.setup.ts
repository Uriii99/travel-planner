import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test as setup } from '@playwright/test';
import { AUTH_FILE, clickAndReload, devVar, USER_FILE, uniq } from './support';

/**
 * Register ONE E2E user through the real UI ("Tạo tài khoản" with the local invite code)
 * and save the signed-in state — cookie and the account pin in localStorage — for every
 * spec (no repeated logins, no rate-limit flakiness). Deleted again by cleanup.teardown.ts.
 */
setup('register the E2E user', async ({ page }) => {
  const username = `e2e${uniq()}`; // 3–32 chars, a–z 0–9 (server rules)
  const password = `e2e-${uniq()}-${uniq()}-pw`; // ≥ 12 chars
  mkdirSync('e2e/.auth', { recursive: true });
  // Kept for login.spec.ts (sign in again) and the cleanup; e2e/.auth/ is gitignored and
  // the file is deleted by the teardown. A throwaway local account.
  writeFileSync(USER_FILE, JSON.stringify({ username, password }));

  await page.goto('/');
  await page.getByRole('tab', { name: 'Tạo tài khoản' }).click();
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByLabel('Mã mời').fill(devVar('INVITE_CODE'));
  // Success reloads into the app — wait for the reload itself, or the storageState
  // below can be captured while the navigation is tearing the page down.
  await clickAndReload(page, () =>
    page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click(),
  );
  await expect(page.getByRole('heading', { name: 'Chuyến đi của tôi' })).toBeVisible();
  await page.context().storageState({ path: AUTH_FILE });
});
