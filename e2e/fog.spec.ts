import { expect, Page, test } from '@playwright/test';
import { Area } from '../src/app/shared/geometry/area';
import { expectForEveryone } from './for-everyone';
import { coast, jon, PretendTable, sitDown, token } from './pretend-table';
import { campaign, Refusal } from './pretend-taverna';

const aldric = () => token('aldric', 'Sir Aldric', 8, 8, { owner: jon.id });
const goblin = () => token('goblin', 'Trasgo', 20, 4);
const here = `/campaigns/${campaign.id}/maps/${coast}`;

test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });
test.slow();

/** The DM with the panel open and the map already covered. */
async function atTheFog(page: Page, eyes = false): Promise<PretendTable> {
  const table = await sitDown(page, { tokens: [aldric(), goblin()] });
  await table.ready();
  table.cover(eyes);
  await openPanel(page);
  await expect(page.getByRole('heading', { name: 'Niebla' })).toBeVisible();
  return table;
}

const openPanel = (page: Page) => page.getByRole('button', { name: 'Niebla', exact: true }).click();
const closePanel = (page: Page) => page.getByRole('button', { name: 'Cerrar' }).click();
/** The part of the map of the last command, in squares counted from 1. */
const has = (table: PretendTable, column: number, row: number) =>
  Area.read(table.fog.mesh, table.commands.at(-1)!['area'] as string).has(
    (column - 0.5) * 100,
    (row - 0.5) * 100,
  );

test('the first time, the DM cuts the image before covering the map', async ({ page }) => {
  const table = await sitDown(page, { tokens: [goblin()] });
  await table.ready();
  const asked: string[] = [];
  let isCut = false;
  table.answers[`PUT ${here}/fog`] = () => {
    asked.push('cover');
    if (!isCut) {
      return new Refusal(409, 'NOT_IN_PIECES');
    }
    table.cover();
    return null;
  };
  table.answers[`PUT ${here}/pieces`] = () => {
    asked.push('cut');
    isCut = true;
    return null;
  };

  await openPanel(page);
  await expect(page.getByText('Los jugadores ven el mapa entero.')).toBeVisible();
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Cubrir el mapa' }).click();

  await expect(page.getByRole('button', { name: 'Descubrir', exact: true })).toBeVisible();
  expect(asked).toEqual(['cover', 'cut', 'cover']);
  await expect(page.getByRole('button', { name: /^Trasgo/ })).toHaveAccessibleName(
    'Trasgo, columna 20, fila 4, bajo la niebla',
  );
});

test('the DM rubs the fog, marks a part of it and changes their mind', async ({ page }) => {
  const table = await atTheFog(page);
  await expectForEveryone(page);
  await closePanel(page);

  await table.drag([18, 4], [22, 4]);
  expect(table.commands.at(-1)).toMatchObject({ type: 'UNCOVER' });
  expect(has(table, 20, 4)).toBe(true);
  expect(has(table, 20, 7)).toBe(false);
  await expect(page.getByRole('button', { name: /^Trasgo/ })).toHaveAccessibleName(
    'Trasgo, columna 20, fila 4',
  );

  await page.keyboard.press('Control+z');
  await expect.poll(() => table.commands.at(-1)).toMatchObject({ type: 'COVER' });
  expect(has(table, 20, 4)).toBe(true);

  await page.keyboard.press('n');
  await page.getByRole('radio', { name: 'Rectángulo' }).check({ force: true });
  await closePanel(page);
  await table.drag([5, 10], [9, 13]);
  expect(table.commands.at(-1)).toMatchObject({ type: 'UNCOVER' });
  expect(has(table, 7, 12)).toBe(true);
  expect(has(table, 10, 12)).toBe(false);

  await page.keyboard.press('n');
  await page.getByRole('button', { name: 'Tapar', exact: true }).click();
  await closePanel(page);
  await table.drag([5, 10], [6, 13]);
  expect(table.commands.at(-1)).toMatchObject({ type: 'COVER' });
});

test('something can be only for one of the players', async ({ page }) => {
  const table = await atTheFog(page);
  await page.getByRole('combobox', { name: 'Para' }).selectOption({ label: 'solo Jon' });
  await expect(page.getByText('Ahora ves el mapa como Jon.')).toBeVisible();

  await page.getByRole('button', { name: 'Descubrirlo todo' }).click();

  await expect.poll(() => table.commands.at(-1)).toMatchObject({ type: 'UNCOVER', only: jon.id });
  await expect(page.getByRole('button', { name: /^Trasgo/ })).toHaveAccessibleName(
    'Trasgo, columna 20, fila 4',
  );
  await page.getByRole('combobox', { name: 'Para' }).selectOption({ label: 'todos' });
  await expect(page.getByRole('button', { name: /^Trasgo/ })).toHaveAccessibleName(
    /bajo la niebla/,
  );
});

test('the DM builds a room, hangs a door and opens it', async ({ page }) => {
  const table = await atTheFog(page, true);
  await expectForEveryone(page);
  await page.getByRole('radio', { name: 'Sala' }).check({ force: true });
  await closePanel(page);

  await table.drag([5, 5], [9, 9]);
  expect(table.commands.at(-1)).toMatchObject({ type: 'BUILD' });
  expect(table.commands.at(-1)!['walls']).toHaveLength(4);

  await page.keyboard.press('n');
  await page.getByRole('radio', { name: 'Puerta' }).check({ force: true });
  await closePanel(page);
  await table.drag([9, 6], [9, 7]);
  // The wall is now in two parts, one at each side of the door.
  await expect.poll(() => [...table.fog.walls.values()].length).toBe(6);

  const door = page.getByRole('button', { name: 'Puerta cerrada. Abrirla' });
  await expect(door).toBeVisible();
  await expectForEveryone(page);
  await door.click();
  await expect(page.getByRole('button', { name: 'Puerta abierta. Cerrarla' })).toBeVisible();
  expect(table.commands.at(-1)).toMatchObject({ type: 'OPEN_DOOR', open: true });
});

test('a player only asks for the parts of the map that they have seen', async ({ page }) => {
  const images: string[] = [];
  page.on('request', (request) => images.push(new URL(request.url()).pathname));
  const table = await sitDown(page, { me: jon, tokens: [aldric()], covered: true });
  await table.ready();
  expect(table.pieces).toEqual([]);
  expect(images).not.toContain('/api/v1/images/1');
  await expect(page.getByRole('button', { name: 'Niebla', exact: true })).toHaveCount(0);

  table.uncover([1, 1], [4, 4]);
  await expect.poll(() => [...table.pieces]).toEqual(['0/0']);

  table.uncover([4, 1], [8, 4]);
  await expect.poll(() => [...table.pieces].sort()).toEqual(['0/0', '0/0', '1/0']);
  await expectForEveryone(page);
});

test('whoever goes in the dark carries a light', async ({ page }) => {
  const table = await sitDown(page, { me: jon, tokens: [aldric()], covered: true });
  await table.ready();
  await page.getByRole('button', { name: /^Sir Aldric/ }).focus();

  await page.getByLabel('Lleva').selectOption('TORCH');

  await expect
    .poll(() => table.commands.at(-1))
    .toEqual({ type: 'CARRY_LIGHT', token: 'aldric', light: 'TORCH' });
  await expectForEveryone(page);
  await page.getByLabel('Lleva').selectOption('');
  await expect.poll(() => table.commands.at(-1)).toMatchObject({ type: 'CARRY_LIGHT' });
  expect(table.commands.at(-1)).not.toHaveProperty('light');
});

test('a player is told that there is no way there', async ({ page }) => {
  const table = await sitDown(page, { me: jon, tokens: [aldric()], covered: true });
  await table.ready();
  table.judge = ({ type }) => (type === 'MOVE_TOKEN' ? 'NO_WAY_THERE' : undefined);

  await table.drag([8, 8], [14, 8]);

  await expect(page.getByText('Por ahí no hay paso')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Sir Aldric/ })).toHaveAccessibleName(
    /columna 8, fila 8/,
  );
  // The others do not see it in the hand any more.
  await expect.poll(() => table.commands.at(-1)).toMatchObject({ type: 'LET_GO_TOKEN' });
});
