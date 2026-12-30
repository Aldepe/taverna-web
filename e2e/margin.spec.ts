import { expect, Page, test } from '@playwright/test';
import { entryOf } from '../src/testing/pretend-catalogue';
import { expectForEveryone } from './for-everyone';
import { jon, lighthouse } from './pretend-campaign';
import { coast, PretendTable, sitDown, token } from './pretend-table';

const aldric = () => token('aldric', 'Sir Aldric', 8, 8, { owner: jon.id, points: 38, most: 44 });

test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });
test.slow();

async function sit(page: Page, me?: typeof jon): Promise<PretendTable> {
  const story = lighthouse(me);
  story.page('fight')!.cover.backstage.map = coast;
  const table = await sitDown(page, { me, tokens: [aldric()], story });
  await table.ready();
  return table;
}

test('an encounter comes to the map, and its sheet follows the turn', async ({ page }) => {
  const table = await sit(page);
  await page.getByRole('button', { name: 'Fichas', exact: true }).click();
  await page.getByRole('button', { name: 'Sacar un encuentro' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sacar un encuentro' });
  await dialog.getByRole('button', { name: /Lo que sube del mar/ }).click();
  await expectForEveryone(page);
  await dialog.getByLabel('Que empiece el combate').check();
  await dialog.getByRole('button', { name: 'Sacarlos al mapa' }).click();

  const first = page.getByRole('button', { name: /^Guerrero sahuagin 1, .*columna 4, fila 3/ });
  await expect(first).toBeAttached();
  await expect(page.getByRole('list').getByText('Guerrero')).toHaveCount(3);
  await page.getByRole('button', { name: 'Primer asalto' }).click();
  const sheet = page.locator('app-fighting section');
  await expect(sheet.getByRole('heading', { level: 2 })).toBeVisible();
  await expectForEveryone(page);

  // Whoever plays in the frieze is the one of the margin, unless it is a character.
  const nameOf = async (what: string) =>
    (await page.locator(what).textContent())!.replace(/\s+/g, ' ').trim();
  const playing = () => nameOf('app-frieze [aria-current] .name');
  for (let i = 0; i < 5; i++) {
    const now = await playing();
    if (now !== 'Sir Aldric') {
      await expect(sheet.getByRole('heading', { level: 2 })).toHaveText(now);
    }
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await expect.poll(playing).not.toBe(now);
  }
  expect(table.commands.filter(({ type }) => type === 'NEXT_TURN')).toHaveLength(6);
});

test('a monster goes from the bestiary to the map', async ({ page }) => {
  const table = await sit(page);
  await page.getByRole('button', { name: 'Margen' }).click();
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  const look = page.locator('app-look-up');
  await look.getByRole('searchbox').fill('aboleth');
  await expect(look.locator('.rows li')).toHaveCount(1);
  await expectForEveryone(page);

  const row = (await look.locator('.rows button').boundingBox())!;
  const seat = await table.seat(12, 9);
  await page.mouse.move(row.x + 40, row.y + 20);
  await page.mouse.down();
  await page.mouse.move(row.x + 90, row.y + 40, { steps: 3 });
  await page.mouse.move(seat.x + 2, seat.y + 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: /^Aboleth, 150 de 150/ })).toBeAttached();

  await page.getByRole('button', { name: 'Ficha', exact: true }).first().click();
  const power = page.getByRole('button', { name: 'Dominar la mente, uso 1 de 2' });
  await power.click();
  await expect(power).toHaveAttribute('aria-pressed', 'true');
  await expectForEveryone(page);
});

test('a player looks up the rules, and sees what the DM shows', async ({ page }) => {
  const { story } = await sit(page, jon);
  await page.getByRole('button', { name: 'Margen' }).click();
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  const look = page.locator('app-look-up');
  await look.getByRole('button', { name: 'Reglas' }).click();
  await look.getByRole('button', { name: /^Agarrado/ }).click();
  await expect(look.getByRole('heading', { name: 'Agarrado' })).toBeVisible();
  await expectForEveryone(page);

  const held = page.getByRole('dialog', { name: 'Lo que te enseñan' });
  const show = (name: string) =>
    story.answer('POST /shown-entries', {
      ...{ page: 'shown', entry: entryOf(name).id },
      readers: { everybody: true, players: [] },
    });
  show('Volar');
  await expect(held.getByRole('heading', { name: 'Volar' })).toBeVisible();
  await expectForEveryone(page);
  await page.keyboard.press('Escape');
  await expect(held).toBeHidden();

  // They already had it in their diary, and there it is again.
  show('Merrow');
  await expect(held.getByRole('heading', { name: 'Merrow' })).toBeVisible();
  await expect(held).not.toContainText(/\d/);
  await expectForEveryone(page);
});

test('in a phone the margin is under the map', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sit(page);
  await page.getByRole('button', { name: 'Margen' }).click();
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  await expect(page.locator('app-look-up .rows li').first()).toBeVisible();
  await expectForEveryone(page);

  await page.getByRole('button', { name: 'Cerrar el margen' }).click();
  await expect(page.locator('app-margin')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Medir' })).toBeVisible();
});
