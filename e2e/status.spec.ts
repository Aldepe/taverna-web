import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const working = {
  version: '0.1.0',
  starts: 7,
  firstStartedAt: '2026-12-28T18:00:00Z',
  startedAt: '2026-12-29T18:00:00Z',
};

test('shows that everything works, and can be used by everyone', async ({ page }) => {
  await page.route('**/api/v1/status', (route) => route.fulfill({ json: working }));

  await page.goto('/');

  await expect(page).toHaveTitle('Server status · Taverna');
  await expect(page.getByRole('status')).toContainText('Everything is working.');
  await expect(page.getByRole('status')).toContainText('0.1.0');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('recovers when the database comes back', async ({ page }) => {
  let databaseWorks = false;
  await page.route('**/api/v1/status', (route) =>
    databaseWorks
      ? route.fulfill({ json: working })
      : route.fulfill({ status: 503, json: { detail: 'The database is not responding.' } }),
  );
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('The database is not responding.');

  databaseWorks = true;
  await page.getByRole('button', { name: 'Check again' }).click();

  await expect(page.getByRole('status')).toContainText('Everything is working.');
});
