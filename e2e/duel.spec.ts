import { expect, test } from '@playwright/test';
import { pretend } from './pretend-taverna';

test.use({ storageState: { cookies: [], origins: [] } });

test('whoever stops the duel finds it stopped, and can start it again', async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on('pageerror', ({ message }) => problems.push(message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  // The machines that run these tests may have no graphics card, and there the processor draws it.
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- it is always called on its canvas
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: object,
    ) {
      return getContext.call(this, type, { ...options, failIfMajorPerformanceCaveat: false });
    } as typeof getContext;
  });
  await pretend(page, { 'GET /session': { firstAccount: false } });
  await page.goto('/entrar');
  await page.getByRole('button', { name: 'Parar la animación' }).click();

  await page.reload();
  const start = page.getByRole('button', { name: 'Poner en marcha la animación' });
  const scene = page.locator('app-duel canvas');
  await expect(start).toBeVisible();
  await expect(scene).not.toHaveClass(/seen/);

  await start.click();
  await expect(scene).toHaveClass(/seen/, { timeout: 60_000 });
  expect(problems).toEqual([]);
});
