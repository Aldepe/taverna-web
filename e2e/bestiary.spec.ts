import { expect, Locator, Page, test } from '@playwright/test';
import drawings from '../src/app/shared/medal/drawings.json' with { type: 'json' };
import { ENTRIES, entryOf } from '../src/testing/pretend-catalogue';
import { expectForEveryone } from './for-everyone';
import { jon, openCampaign } from './pretend-campaign';
import { campaign } from './pretend-taverna';

const here = `/campanas/${campaign.id}`;
const at = (place: string, name: string) => `/${place}/${entryOf(name).id}`;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const pages: [string, { id: string; name: string }?][] = [
  ['/bestiario'],
  [at('bestiario', 'Aboleth')],
  [at('bestiario', 'Mago')],
  [at('conjuros', 'Bola de fuego')],
  [at('equipo', 'Arco largo')],
  [at('reglas', 'Ritmo de viaje')],
  ['/fuentes'],
  ['/encuentros'],
  ['/criaturas'],
  ['/pagina/fight'],
  ['/pagina/seen'],
  ['/conjuros', jon],
  ['/pagina/seen', jon],
  ['/pagina/spell', jon],
];

/** The name of what is open says more than its identifier. */
const named = (address: string) =>
  address.replace(/[\da-f-]{36}/, (id) => ENTRIES.find((entry) => entry.id === id)!.name);

for (const [address, me] of pages) {
  const who = me ? ' as a player' : '';
  test(`everyone can use ${named(address)}${who}`, async ({ page }) => {
    await openCampaign(page, address, { me });
    await page.waitForLoadState('networkidle');

    await expectForEveryone(page);
  });
}

/** Takes something and leaves it in the middle of something else, or in another part of it. */
async function drag(page: Page, from: Locator, to: Locator, [x, y] = [0.5, 0.5]): Promise<void> {
  await from.scrollIntoViewIfNeeded();
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + 24, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + a.height / 2 + 10, { steps: 3 });
  await page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 6 });
  await page.mouse.up();
}

test('the DM drags monsters to an encounter and sees how hard it gets', async ({ page }) => {
  const { story } = await openCampaign(page, '/bestiario');
  const list = page.locator('app-finder');
  const tray = page.getByRole('region', { name: 'El encuentro que preparas' });

  // The first one asks which encounter it is for.
  await drag(page, list.getByRole('button', { name: /^Aboleth/ }), tray);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Lo que sube del mar/ })
    .click();
  await expect(tray).toContainText('Aboleth');
  await expect(tray).toContainText('Más que alta');
  await expectForEveryone(page);

  await drag(page, list.getByRole('button', { name: /^Merrow/ }), tray);
  await expect(tray).toContainText('×2');
  // Somewhere else, it goes back to its place.
  await drag(page, list.getByRole('button', { name: /^Mago/ }), page.locator('app-header'));
  await expect(tray).not.toContainText('Mago');
  // And taking it is not opening it.
  expect(page.url()).not.toContain('bestiario/');

  expect(story.encounters.of('fight').enemies.map(({ name, count }) => [name, count])).toEqual([
    ['Guerrero sahuagin', 3],
    ['Merrow', 2],
    ['Aboleth', 1],
  ]);
});

test('on a phone, the encounter leaves the room to the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await openCampaign(page, at('bestiario', 'Merrow'));
  await page.getByRole('button', { name: 'Añadir al encuentro' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Lo que sube del mar/ })
    .click();

  const tray = page.getByRole('region', { name: 'El encuentro que preparas' });
  await expect(tray).toContainText('5 enemigos');
  await expect(tray).not.toContainText('Guerrero sahuagin');
  expect((await tray.boundingBox())!.height).toBeLessThan(100);
  await expectForEveryone(page);

  await tray.getByRole('button', { name: 'Quién hay en el encuentro' }).click();
  await expect(tray).toContainText('Guerrero sahuagin');
  await expectForEveryone(page);
});

test('the enemies are left where they are going to wait', async ({ page }) => {
  const { story } = await openCampaign(page, '/pagina/fight');
  const map = page.getByRole('group', { name: 'Dónde esperan en La costa' });
  const waiting = page.locator('app-place-enemies .waiting');
  await expect(map).toBeVisible();

  await waiting.getByRole('button', { name: /Merrow/ }).scrollIntoViewIfNeeded();
  await drag(page, waiting.getByRole('button', { name: /Merrow/ }), map, [0.76, 0.42]);

  // It is a big one, so it is in the corner of four squares: 600 of 800, and 200 of 500.
  const spots = () => story.encounters.of('fight').enemies.map((enemy) => enemy.spots);
  await expect.poll(() => spots()[1]).toEqual([{ x: 600, y: 200 }]);
  await expect(map.getByRole('button', { name: 'Merrow, columna 7, fila 3' })).toBeVisible();

  const goblin = map.getByRole('button', { name: /^Guerrero sahuagin 1/ });
  await drag(page, goblin, waiting);
  await expect.poll(() => spots()[0]).toEqual([]);
  await expectForEveryone(page);
});

test('a monster of the DM is written on its own sheet', async ({ page }) => {
  // Two hundred and some drawings have to be looked at, by day and by night.
  test.slow();
  const { story } = await openCampaign(page, at('bestiario', 'Merrow'));
  await page.getByRole('button', { name: 'Hacer una variante' }).click();
  const desk = page.locator('app-monster-desk');
  await expect(desk).toBeVisible();
  await expect(desk.locator('.ProseMirror').first()).toBeVisible();
  await expectForEveryone(page);

  await desk.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Merrow viejo');
  await desk.getByRole('textbox', { name: 'Clase de armadura' }).fill('16');
  await desk.getByRole('button', { name: '+ Reacción' }).click();
  const row = desk.getByRole('group', { name: 'Reacción nueva' });
  await row.locator('.ProseMirror').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.press('ControlOrMeta+i');
  await page.keyboard.type('Respuesta:');
  await page.keyboard.press('ControlOrMeta+i');
  await page.keyboard.type(' se sumerge.');

  const written = () => story.catalogue.entries.at(-1)!;
  await expect
    .poll(() => written().monster!.reactions)
    .toEqual([{ name: 'Reacción nueva', text: '*Respuesta:* se sumerge.' }]);
  expect(written()).toMatchObject({ name: 'Merrow viejo', monster: { armorClass: 16 } });

  await page.getByRole('button', { name: 'Cambiar su dibujo' }).click();
  await expect(page.getByRole('dialog').locator('.drawings button')).toHaveCount(
    Object.keys(drawings).length,
  );
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Dibujo: kraken-tentacle' }).click();
  await page.getByRole('button', { name: 'Turquesa' }).click();
  await expect
    .poll(() => written().monster!.emblem)
    .toEqual({ drawing: 'kraken-tentacle', enamel: 'TEAL' });
});

test('in a phone the sheet takes the place of the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCampaign(page, '/bestiario');
  await expectForEveryone(page);

  await page.getByRole('button', { name: /^Aboleth/ }).click();
  await expect(page.getByRole('heading', { name: 'Aboleth' })).toBeVisible();
  await expect(page.locator('app-finder')).toBeHidden();
  await expectForEveryone(page);

  await page.getByRole('link', { name: 'Volver a la lista' }).click();
  await expect(page.locator('app-finder')).toBeVisible();
  await expect(page).toHaveURL(`${here}/bestiario`);
});
