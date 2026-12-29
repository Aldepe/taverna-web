import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';

/** By day and by night: nothing that somebody could not use, and nothing that sticks out at the side. */
export async function expectForEveryone(page: Page): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    expect((await new AxeBuilder({ page }).analyze()).violations, colorScheme).toEqual([]);
  }
  const extra = () => document.documentElement.scrollWidth - innerWidth;
  expect(await page.evaluate(extra)).toBeLessThanOrEqual(0);
}
