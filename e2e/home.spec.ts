import { expect, test } from '@playwright/test';
import { collectConsoleErrors } from './support';

// A first visit: nobody signed in (not the shared E2E state).
test.use({ storageState: { cookies: [], origins: [] } });

test('home page loads the login screen without console errors', async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sổ Tay Hành Trình' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Đăng nhập' })).toBeVisible();
  await expect(page.getByLabel('Tên đăng nhập')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(errors).toEqual([]);
});
