import { expect, Page, test } from '@playwright/test';
import { ALDRIC, LIA, TEA } from '../src/testing/pretend-party';
import { expectForEveryone } from './for-everyone';
import { jon, lighthouse, openCampaign, withHeroes } from './pretend-campaign';
import { PretendTable, sitDown, token } from './pretend-table';

test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });

const visit = (page: Page, address: string, me?: typeof jon) =>
  openCampaign(page, address, { me, story: withHeroes(lighthouse(me)) });

/** Sir Aldric and Lía are on the map, in front of a goblin. The fight has begun, and he goes first. */
async function sit(page: Page, me?: typeof jon): Promise<PretendTable> {
  const story = withHeroes(lighthouse(me));
  const { party } = story;
  const table = await sitDown(page, {
    me,
    story,
    tokens: [
      token('aldrics', 'Sir Aldric', 8, 8, { ...party.characters.get(ALDRIC)!, points: 44 }),
      token('lias', 'Lía', 9, 9, { ...party.characters.get(LIA)!, points: 32 }),
      token('goblin', 'Trasgo', 12, 8, { points: 10 }),
    ],
    combat: {
      ...{ round: 1, playing: 'aldrics' },
      fighters: [
        { token: 'aldrics', initiative: 18 },
        { token: 'goblin', initiative: 12 },
        { token: 'lias', initiative: 7 },
      ],
    },
  });
  await table.ready();
  return table;
}

const pages: [string, typeof jon?][] = [
  [`/personaje/${ALDRIC}`, jon],
  [`/personaje/${LIA}`, jon],
  [`/personaje/${TEA}`],
  ['/grupo'],
  ['/grupo', jon],
  ['/personaje-nuevo', jon],
  ['/clases/escribir'],
  ['/conjuros/escribir'],
  ['/fuentes'],
  ['/pagina/four'],
];

for (const [address, me] of pages) {
  test(`everyone can use ${address}${me ? ' as a player' : ''}`, async ({ page }) => {
    await visit(page, address, me);
    await page.waitForLoadState('networkidle');

    await expectForEveryone(page);
  });
}

test('what is touched in the sheet is rolled, and read by whoever cannot see it', async ({
  page,
}) => {
  const { story } = await visit(page, `/personaje/${ALDRIC}`, jon);
  story.party.luck = [17];

  await page.getByRole('button', { name: /^Percepción/ }).click();

  await expect(page.locator('app-dice-overlay .ribbon')).toContainText('21');
  await expect(page.locator('app-dice-overlay [role=status]')).toHaveText(
    'Sir Aldric, Percepción: 21',
  );
  await expectForEveryone(page);
});

test('the dialogs of the sheet are for everyone too', async ({ page }) => {
  await visit(page, `/personaje/${ALDRIC}`, jon);
  const dialog = page.getByRole('dialog');
  const closes = async () => {
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  };

  await page.getByRole('button', { name: /^1 ?Bendición/ }).click();
  await expect(dialog.getByRole('button', { name: /Con uno de nivel 1/ })).toBeVisible();
  await expectForEveryone(page);
  await closes();

  await page.getByRole('button', { name: 'Descansar' }).click();
  await expectForEveryone(page);
  await closes();

  await page.getByRole('button', { name: 'Elegir ahora' }).click();
  await expect(dialog.getByRole('button', { name: 'Naipes' })).toBeVisible();
  await expectForEveryone(page);
  await closes();

  await page.getByRole('button', { name: 'Cambiar', exact: true }).click();
  await page.locator('app-hero-facts button').first().click();
  await expect(dialog.getByText('Cota de malla')).toBeVisible();
  await expectForEveryone(page);
});

test('a player fights from the margin of the map', async ({ page }) => {
  const table = await sit(page, jon);
  const { party } = table.story;
  party.luck = [15, 6];
  if (await page.locator('app-margin').isHidden()) {
    await page.getByRole('button', { name: 'Margen' }).click();
  }
  const sheet = page.locator('app-hero-margin');
  await expect(sheet.getByRole('heading', { name: 'Sir Aldric' })).toBeVisible();
  const reaction = sheet.getByRole('button', { name: 'Reacción' });
  await reaction.click();
  await expect(reaction).toHaveAttribute('aria-pressed', 'true');
  await expectForEveryone(page);

  await sheet.getByRole('button', { name: 'A Trasgo' }).click();
  await sheet.getByRole('button', { name: /^Atacar con Espada larga/ }).click();
  const ribbon = page.locator('app-dice-overlay');
  await expect(ribbon.getByText(/^Acierta a/)).toBeVisible();
  await expectForEveryone(page);
  await ribbon.getByRole('button', { name: 'Tirar el daño' }).click();
  await expect(ribbon.locator('.ribbon')).toContainText('Espada larga, daño');

  expect(party.rolls.map(({ kind, aim }) => [kind, aim?.token])).toEqual([
    ['ATTACK', 'goblin'],
    ['DAMAGE', 'goblin'],
  ]);
  await page.getByRole('button', { name: 'Tiradas', exact: true }).click();
  await expect(page.locator('app-rolls-log ol li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Mis dados' }).click();
  await expectForEveryone(page);
});

test('the DM asks for a roll, and sees how it goes', async ({ page }) => {
  const table = await sit(page);
  await page.getByRole('button', { name: 'Margen' }).click();
  await page.getByRole('button', { name: 'Tiradas', exact: true }).click();
  await page.getByRole('button', { name: 'Pedir una tirada' }).click();
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Pedirla' }).click();

  const card = page.locator('app-request-card');
  await expect(card.getByText('aún no ha tirado')).toHaveCount(2);
  const [{ id }] = table.story.party.requests;
  table.story.party.passes(id, ALDRIC, 18);
  await expect(card.getByText('18')).toBeVisible();
  await expectForEveryone(page);
});

test('a player answers what their DM asks for', async ({ page }) => {
  const { story } = await visit(page, `/personaje/${ALDRIC}`, jon);
  story.party.ask({
    ...{ id: 'r', kind: 'SAVE', key: 'WISDOM', blind: false, tokens: [] },
    characters: [ALDRIC],
  });
  const note = page.getByRole('alert').filter({ hasText: 'Tu DM te pide' });
  await expect(note).toContainText('Salvación de Sabiduría');
  await expectForEveryone(page);

  await note.getByRole('button', { name: 'Tirar' }).click();
  await expect(note).toBeHidden();
});

test('the dice fall and then they can be read', async ({ page, browser }) => {
  void page;
  const moving = await browser.newContext({ reducedMotion: 'no-preference' });
  const other = await moving.newPage();
  const { story } = await openCampaign(other, `/personaje/${ALDRIC}`, {
    ...{ me: jon, story: withHeroes(lighthouse(jon)) },
  });
  story.party.luck = [20];

  await other.getByRole('button', { name: /^Atletismo/ }).click();

  await expect(other.locator('app-dice-overlay canvas.shown')).toBeAttached();
  await expect(other.locator('app-dice-overlay strong.best')).toHaveText('27', { timeout: 20_000 });
  await moving.close();
});

test('the DM shares out what they have found', async ({ page }) => {
  const { story } = await visit(page, '/grupo');
  await page.getByLabel('Piezas de oro').fill('90');
  await page.getByLabel('Piezas de oro').press('Enter');
  await expect(page.getByText('A cada uno le tocan 30 po.')).toBeVisible();

  await page.getByRole('button', { name: 'Repartirlo' }).click();

  await expect(page.getByText('Repartido. Ya lo tienen en su ficha.')).toBeVisible();
  expect(story.dm).toBe(true);
});
