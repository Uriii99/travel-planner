import { expect, test } from '@playwright/test';
import { collectConsoleErrors, uniq } from './support';

/**
 * Happy path as a signed-in user (state from auth.setup.ts): create a trip, add an
 * activity, log an expense — then check the server has it all (local-first app: the
 * screen alone would also show data that never synced).
 */
test('create a trip, add an activity, log an expense — and it reaches the server', async ({
  page,
}) => {
  const errors = collectConsoleErrors(page);
  const tripName = `E2E Đà Lạt ${uniq()}`;

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Chuyến đi của tôi' })).toBeVisible();

  // Trip — "Chuyến mới" in the header opens "Chuyến đi mới"; default dates are fine.
  await page.getByRole('button', { name: 'Chuyến mới' }).click();
  const tripDialog = page.getByRole('dialog', { name: 'Chuyến đi mới' });
  await tripDialog.getByLabel('Tên chuyến đi').fill(tripName);
  await tripDialog.getByRole('button', { name: 'Tạo chuyến đi' }).click();
  await expect(page).toHaveURL(/\/trip\//);
  await expect(page.getByText(tripName).first()).toBeVisible();

  // Activity — on the (empty) first day of the itinerary.
  await page.getByRole('button', { name: 'Thêm hoạt động' }).first().click();
  const activityDialog = page.getByRole('dialog', { name: 'Thêm hoạt động' });
  await activityDialog.getByLabel('Tên hoạt động').fill('Đi bộ quanh Hồ Xuân Hương');
  await activityDialog.getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(activityDialog).toBeHidden();
  await expect(page.getByText('Đi bộ quanh Hồ Xuân Hương').first()).toBeVisible();

  // Expense — Chi tiêu tab → "Ghi chi tiêu" → 50k, Ăn uống.
  await page
    .getByRole('navigation', { name: 'Chế độ xem chuyến đi' })
    .getByRole('button', { name: 'Chi tiêu' })
    .click();
  await page.getByRole('button', { name: 'Ghi chi tiêu' }).first().click();
  const expenseDialog = page.getByRole('dialog', { name: 'Ghi chi tiêu' });
  await expenseDialog.getByLabel('Số tiền').fill('50k');
  await expenseDialog.getByRole('button', { name: 'Ăn uống' }).click();
  await expenseDialog.getByRole('button', { name: 'Ghi lại' }).click();
  await expect(expenseDialog).toBeHidden();
  await expect(page.getByText(/50\.000/).first()).toBeVisible();

  // The server has the trip with its activity and expense (sync is debounced → poll).
  await expect
    .poll(
      async () => {
        const list = (await (await page.request.get('/api/trips')).json()) as {
          trips: { id: string; name: string }[];
        };
        const meta = list.trips.find((t) => t.name === tripName);
        if (!meta) return 'trip not on the server yet';
        const { trip } = (await (await page.request.get(`/api/trips/${meta.id}`)).json()) as {
          trip: {
            days: { activities: { title: string }[] }[];
            expenses: { amount: number }[];
          };
        };
        const activities = trip.days.flatMap((d) => d.activities.map((a) => a.title));
        return `${activities.join('|')} · ${trip.expenses.map((e) => e.amount).join('|')}`;
      },
      { timeout: 20_000 },
    )
    .toBe('Đi bộ quanh Hồ Xuân Hương · 50000');

  expect(errors).toEqual([]);
});
