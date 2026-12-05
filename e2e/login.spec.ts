import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { clickAndReload, collectConsoleErrors, e2eUser } from './support';

/**
 * Sign out and sign in again with the E2E user — the login form, and "Ghi nhớ trên máy
 * này" (PR #29): ticked → a 30-day cookie; unticked → a browser-session cookie that is
 * gone when the browser closes.
 */
async function sessionCookie(context: BrowserContext) {
  return (await context.cookies()).find((c) => c.name === '__Host-session');
}

async function signIn(page: Page, remember: boolean) {
  const { username, password } = e2eUser();
  await page.getByLabel('Tên đăng nhập').fill(username);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  const box = page.getByRole('checkbox', { name: 'Ghi nhớ trên máy này' });
  await expect(box).toBeChecked(); // ticked by default
  if (!remember) await box.uncheck();
  // Signing in reloads the page — wait for the reload, not just the destination render.
  await clickAndReload(page, () =>
    page.getByRole('button', { name: 'Đăng nhập', exact: true }).click(),
  );
  await expect(page.getByRole('heading', { name: 'Kế hoạch của tôi' })).toBeVisible();
}

test.describe('its own session', () => {
  // Issue #44: "Thoát" now revokes the session on the server. Signing out the shared
  // session from auth.setup.ts would sign out every spec that runs after this one.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('sign out from the account menu, then sign in again WITHOUT "Ghi nhớ"', async ({
    page,
    context,
  }) => {
    const errors = collectConsoleErrors(page);
    const { username } = e2eUser();
    await page.goto('/');
    await signIn(page, true);
    expect(errors, 'console errors while signed in').toEqual([]);

    await page.getByRole('button', { name: `Tài khoản ${username}` }).click();
    await page.getByRole('menuitem', { name: 'Thoát', exact: true }).click();
    // F20 (GĐ 8 UI-2): sign-out confirms in the app's ConfirmDialog first — the dialog's
    // confirm button is the click that actually signs out and reloads.
    await clickAndReload(page, () =>
      page
        .getByRole('dialog', { name: 'Thoát tài khoản' })
        .getByRole('button', { name: 'Thoát', exact: true })
        .click(),
    );
    await expect(page.getByRole('tab', { name: 'Đăng nhập' })).toBeVisible();
    expect(await sessionCookie(context)).toBeUndefined();
    // Signing out drops the cookie and reloads: a background request (sync, templates) that
    // left in that instant gets a 401 — expected, it is what "signed out" means. Not counted.
    errors.length = 0;

    await signIn(page, false);
    const cookie = await sessionCookie(context);
    expect(cookie?.expires).toBe(-1); // browser-session cookie: no Max-Age
    expect(await page.evaluate(() => localStorage.getItem('travel-planner:ephemeral'))).toBe('1');
    expect(errors, 'console errors while signing in again').toEqual([]);
  });
});

test.describe('a fresh browser', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('sign in WITH "Ghi nhớ" (default) → a 30-day cookie', async ({ page, context }) => {
    const errors = collectConsoleErrors(page);
    await page.goto('/');
    await signIn(page, true);
    const cookie = await sessionCookie(context);
    const days = ((cookie?.expires ?? 0) * 1000 - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29);
    expect(await page.evaluate(() => localStorage.getItem('travel-planner:ephemeral'))).toBeNull();
    expect(errors).toEqual([]);
  });
});
