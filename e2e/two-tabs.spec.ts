import { expect, test, type Page } from '@playwright/test';
import { collectConsoleErrors, uniq } from './support';

/**
 * Issue #43: the same trip open in two tabs, an activity added in each at (almost) the
 * same moment. Whichever way the timing falls, nothing may be lost silently: either both
 * activities end up in both tabs, or the "Sửa cùng lúc ở hai tab" banner asks the user.
 */
test('two tabs adding to the same trip at once never silently lose an activity', async ({
  page: a,
  context,
}) => {
  const errors = collectConsoleErrors(a);
  const tripName = `E2E hai tab ${uniq()}`;

  await a.goto('/');
  await a.getByRole('button', { name: 'Kế hoạch mới' }).click();
  const tripDialog = a.getByRole('dialog', { name: 'Kế hoạch mới' });
  await tripDialog.getByLabel('Tên kế hoạch').fill(tripName);
  await tripDialog.getByRole('button', { name: 'Tạo kế hoạch' }).click();
  await expect(a).toHaveURL(/\/trip\//);

  const b = await context.newPage();
  errors.push(...collectConsoleErrors(b));
  await b.goto(a.url());
  await expect(b.getByText(tripName).first()).toBeVisible();

  const openAdd = async (p: Page, title: string) => {
    await p.getByRole('button', { name: 'Thêm hoạt động' }).first().click();
    const d = p.getByRole('dialog', { name: 'Thêm hoạt động' });
    await d.getByLabel('Tên hoạt động').fill(title);
    return d.getByRole('button', { name: 'Thêm', exact: true });
  };
  const [saveA, saveB] = [await openAdd(a, 'Alpha'), await openAdd(b, 'Beta')];
  await Promise.all([saveA.click(), saveB.click()]);

  const banner = (p: Page) => p.getByText('Sửa cùng lúc ở hai tab');
  const shows = async (p: Page, t: string) => (await p.getByText(t, { exact: true }).count()) > 0;
  await expect
    .poll(
      async () => {
        if ((await banner(a).count()) > 0 || (await banner(b).count()) > 0) return 'conflict';
        const all = await Promise.all([a, b].flatMap((p) => [shows(p, 'Alpha'), shows(p, 'Beta')]));
        return all.every(Boolean) ? 'merged' : 'pending';
      },
      { timeout: 10_000 },
    )
    .not.toBe('pending');

  // A conflict is resolved by the user — keeping one side lands in both tabs.
  for (const p of [a, b]) {
    if ((await banner(p).count()) === 0) continue;
    const mine = (await shows(p, 'Alpha')) ? 'Alpha' : 'Beta';
    await p.getByRole('button', { name: 'Giữ bản ở tab này' }).click();
    await expect(banner(p)).toBeHidden();
    const other = p === a ? b : a;
    await expect(other.getByText(mine, { exact: true }).first()).toBeVisible();
  }

  expect(errors).toEqual([]);
});
