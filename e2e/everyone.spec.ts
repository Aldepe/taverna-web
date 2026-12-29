import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { Answers, campaign, invitation, lucia, nerea, pretend } from './pretend-taverna';

const visitor: Answers = {
  'GET /session': { firstAccount: false },
  'POST /invitations/preview': { campaign: campaign.name, dm: 'Nerea' },
  'POST /email-links/check': { purpose: 'CREATE_ACCOUNT', email: lucia.email },
  'GET /status': {
    version: '0.2.0',
    starts: 7,
    firstStartedAt: '2026-12-28T18:00:00Z',
    startedAt: '2026-12-29T18:00:00Z',
  },
};

const seen = { signedInAt: '2026-12-26T18:00:00Z', lastUsedAt: '2026-12-27T18:00:00Z' };
const member: Answers = {
  'GET /session': { account: nerea, firstAccount: false },
  'GET /campaigns': [
    { ...campaign, dm: 'Nerea', players: 4 },
    { ...campaign, id: '8', role: 'PLAYER', dm: 'Iker', players: 2 },
  ],
  [`GET /campaigns/${campaign.id}`]: { ...campaign, invitation },
  'GET /account/sessions': [
    { ...seen, id: 'a', current: true, browser: 'Windows Chrome' },
    { ...seen, id: 'b', current: false, browser: 'iPad Safari' },
  ],
};

const pages: [string, Answers, string?][] = [
  ['/entrar', visitor],
  ['/contrasena', visitor],
  ['/cuenta-nueva#secreto', visitor],
  ['/unirse#secreto', visitor],
  ['/estado', visitor],
  ['/no-existe', visitor],
  ['/campanas', member],
  ['/campanas', member, 'Crear una campaña'],
  [`/campanas/${campaign.id}`, member],
  [`/campanas/${campaign.id}`, member, 'Borrar la campaña…'],
  ['/cuenta', member],
];

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const [address, answers, button] of pages) {
  test(`everyone can use ${address}${button ? ` › ${button}` : ''}`, async ({ page }) => {
    await pretend(page, answers);
    await page.goto(address);
    await expect(page.locator('h1')).toBeVisible();
    if (button) {
      await page.getByRole('button', { name: button }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    }

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect((await new AxeBuilder({ page }).analyze()).violations, colorScheme).toEqual([]);
    }
    // Nothing sticks out at the side.
    const extra = () => document.documentElement.scrollWidth - innerWidth;
    expect(await page.evaluate(extra)).toBeLessThanOrEqual(0);
  });
}
