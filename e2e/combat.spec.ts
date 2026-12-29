import { expect, Page, test } from '@playwright/test';
import { CombatView } from '../src/app/core/api/models';
import { expectForEveryone } from './for-everyone';
import { jon, sitDown, token } from './pretend-table';

const aldric = () => token('aldric', 'Sir Aldric', 8, 8, { owner: jon.id, points: 38, most: 44 });
const goblin = () => token('goblin', 'Trasgo 1', 11, 7, { points: 7, bonus: 2 });
const dragon = () => token('dragon', 'Dragón verde', 14, 5, { points: 118, most: 136, size: 3 });
const tokens = () => [aldric(), goblin(), dragon()];

/** Aldric, the goblin and the dragon, in this order. */
const fighting = (playing: string): CombatView => ({
  ...{ round: 2, playing },
  fighters: [
    { token: 'aldric', initiative: 16 },
    { token: 'goblin', initiative: 12 },
    { token: 'dragon', initiative: 9 },
  ],
});

const arch = (page: Page, name: string) =>
  page.locator('app-frieze').getByRole('button', { name: new RegExp(`^${name}`) });

// Without a graphics card, the processor has to draw the map, and it notices how many pixels there are.
test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });
test.slow();

test('the DM plays a whole combat from the map', async ({ page }) => {
  const table = await sitDown(page, { tokens: tokens() });
  await table.ready();

  await page.getByRole('button', { name: 'Combate' }).click();
  await page.getByRole('button', { name: 'Tirar iniciativa' }).click();
  await expect(arch(page, 'Sir Aldric')).toHaveAccessibleName(/sin iniciativa todavía/);
  table.fight({ type: 'WRITE_INITIATIVE', token: 'aldric', value: 17 });
  await expect(arch(page, 'Sir Aldric')).toHaveAccessibleName(/iniciativa 17/);

  await page.getByRole('button', { name: 'Primer asalto' }).click();
  await expect(arch(page, 'Sir Aldric')).toHaveAccessibleName(/le toca/);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(arch(page, 'Trasgo 1')).toHaveAccessibleName(/le toca/);

  await arch(page, 'Trasgo 1').click();
  await page.getByLabel('Puntos para Trasgo 1').fill('9');
  await page.getByRole('button', { name: 'Daño', exact: true }).click();
  await expect(arch(page, 'Trasgo 1')).toHaveAccessibleName(/Caído/);
  await page.getByRole('button', { name: 'Cerrar' }).click();

  await arch(page, 'Dragón verde').click();
  await page.getByRole('button', { name: 'Asustado' }).click();
  await expect(page.getByText('Mientras vea lo que teme')).toBeVisible();
  await page.getByRole('button', { name: '2 asaltos' }).click();
  await expect(arch(page, 'Dragón verde')).toHaveAccessibleName(/Asustado/);
  await page.getByRole('button', { name: 'Cerrar' }).click();

  await page.getByRole('button', { name: 'Combate', exact: true }).click();
  await page.getByRole('button', { name: 'Terminar el combate' }).click();
  await page.getByRole('button', { name: 'Terminarlo' }).click();
  await expect(page.locator('app-frieze')).toBeHidden();
});

test('a player is told that it is their turn', async ({ page }) => {
  const table = await sitDown(page, { me: jon, tokens: tokens(), combat: fighting('dragon') });
  await expect(arch(page, 'Dragón verde')).toHaveAccessibleName(/le toca.*Herido/);
  await expect(page).toHaveTitle('La costa · Taverna');

  table.fight({ type: 'NEXT_TURN', token: 'dragon', round: 2 });

  await expect(page.getByText('Te toca, Sir Aldric', { exact: true })).toBeVisible();
  await expect(page).toHaveTitle('● Te toca · La costa · Taverna');
  await page.getByRole('button', { name: 'Terminar turno' }).click();
  await expect.poll(() => table.commands.at(-1)).toMatchObject({ type: 'NEXT_TURN', round: 3 });
  await expect(page).toHaveTitle('La costa · Taverna');
});

test('a blow for several is chosen on the map', async ({ page }) => {
  const table = await sitDown(page, { tokens: tokens(), combat: fighting('aldric') });
  await table.ready();
  await page.getByRole('button', { name: 'Combate', exact: true }).click();
  await page.getByRole('button', { name: 'Daño a varios a la vez' }).click();
  await expect(page.getByText('Todavía no has elegido a nadie.')).toBeVisible();

  // With the frieze, the map goes a little down.
  await page.waitForTimeout(600);
  const touch = async (column: number, row: number) => {
    const { x, y } = await table.seat(column, row);
    await page.mouse.click(x, y);
  };
  await touch(14, 5);
  await touch(11, 7);
  await touch(11, 7);
  await expect(page.getByText('2 elegidos, 1 con la mitad.')).toBeVisible();

  await page.getByLabel('Puntos para los elegidos').fill('6');
  await page.keyboard.press('Enter');
  await expect(arch(page, 'Trasgo 1')).toHaveAccessibleName(/4 de 7/);
  await expect(arch(page, 'Dragón verde')).toHaveAccessibleName(/112 de 136/);
});

test('a character waits in the bag for the next map', async ({ page }) => {
  const table = await sitDown(page, { tokens: tokens() });
  await table.ready();
  await page.getByRole('button', { name: 'Fichas' }).click();

  await page.getByRole('button', { name: 'Poner a Téa' }).click();

  await expect(page.getByRole('button', { name: /^Téa, 24 de 31/ })).toBeAttached();
  expect(table.commands.at(-1)).toMatchObject({
    ...{ type: 'PUT_TOKEN', creature: { id: table.waiting.creature.id } },
  });
  await expect(page.getByRole('button', { name: 'Poner a Téa' })).toBeHidden();
});

const SCREENS = {
  'the frieze': () => Promise.resolve(),
  'the quick sheet': (page: Page) => arch(page, 'Trasgo 1').click(),
  'the sheet of a creature': async (page: Page) => {
    await arch(page, 'Dragón verde').click();
    await page.getByRole('button', { name: 'Ficha', exact: true }).click();
    await expect(page.getByLabel('Nombre de la ficha')).toHaveValue('Dragón verde');
  },
  'the panel of the combat': (page: Page) =>
    page.getByRole('button', { name: 'Combate', exact: true }).click(),
};

for (const [name, open] of Object.entries(SCREENS)) {
  test(`everyone can use ${name}`, async ({ page }) => {
    const table = await sitDown(page, { tokens: tokens(), combat: fighting('aldric') });
    await table.ready();
    await open(page);

    await expectForEveryone(page);
  });
}

test('everyone can say what they have rolled, on the page and on the table', async ({ page }) => {
  const waiting = { round: 0, fighters: [{ token: 'aldric' }, { token: 'goblin', initiative: 9 }] };
  const table = await sitDown(page, { me: jon, tokens: tokens(), combat: waiting });
  await table.ready();
  await expect(page.getByText('¿Qué iniciativa saca Sir Aldric?')).toBeVisible();
  await expectForEveryone(page);

  await page.getByRole('button', { name: 'Ver como Maqueta' }).click();
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Que tire Taverna' }).click();
  await expect(arch(page, 'Sir Aldric')).toHaveAccessibleName(/iniciativa 10/);
});
