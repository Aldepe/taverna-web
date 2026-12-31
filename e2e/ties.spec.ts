import { expect, Page, test } from '@playwright/test';
import { ALDRIC } from '../src/testing/pretend-party';
import { everybody } from '../src/testing/pretend-story';
import { expectForEveryone } from './for-everyone';
import { elvira, jon, lighthouse, openCampaign, withHeroes } from './pretend-campaign';
import { nerea } from './pretend-taverna';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

function family(me: { id: string }) {
  return withHeroes(lighthouse(me))
    .tie('owes', ['tomas', 'debe dinero a', 'guild'], { kind: 'DEBT', readers: everybody })
    .tie('home', ['tomas', 'vive en', 'cape'], { kind: 'WHERE', readers: everybody })
    .tie('hides', ['tomas', 'sabe dónde está', elvira], { back: 'huye de', kind: 'DEBT' });
}

const open = (page: Page, me: { id: string; name: string }, address = '/relaciones') =>
  openCampaign(page, address, { me, story: family(me) });
const node = (page: Page, name: string) => page.locator('.node', { hasText: name });

for (const me of [nerea, jon]) {
  test(`everyone can use the relations as ${me.name}`, async ({ page }) => {
    await open(page, me, '/relaciones?de=tomas');
    await expect(node(page, 'Tomás')).toBeVisible();
    await expectForEveryone(page);

    await page.getByRole('button', { name: 'Verlos todos' }).click();
    await expect(node(page, 'Cabo Hondo')).toBeVisible();
    await expectForEveryone(page);

    await node(page, 'Tomás').click();
    await expect(page.getByText('debe dinero a').first()).toBeVisible();
    await expectForEveryone(page);
  });
}

test('a player does not get to know that there is anything else', async ({ page }) => {
  await open(page, jon, '/relaciones?de=tomas');

  await expect(page.locator('.node')).toHaveCount(3);
  await expect(page.locator('body')).not.toContainText('sabe dónde está');
  await expect(page.locator('body')).not.toContainText('Elvira');
});

test('whoever is touched goes to the middle', async ({ page }) => {
  await open(page, nerea, '/relaciones?de=tomas');

  await node(page, 'La Cofradía de la Sal').click();

  await expect(page).toHaveURL(/de=guild/);
  await expect(node(page, 'La Cofradía de la Sal')).toHaveAttribute('aria-pressed', 'true');
  await expect(node(page, 'Cabo Hondo')).toHaveCount(0);
  await page.goBack();
  await expect(node(page, 'Cabo Hondo')).toBeVisible();
});

test('the DM writes a relation, changes it and deletes it', async ({ page }) => {
  const { story } = await open(page, nerea, '/relaciones?de=tomas');
  await page.getByRole('button', { name: '+ Relación' }).click();
  await page.getByRole('radio', { name: 'Familia' }).check({ force: true });
  await page.getByLabel('Qué tiene que ver Tomás con lo otro').fill('es el padre de');
  await page.getByLabel('Con quién o con qué').fill('sir aldric');
  await expect(page.getByLabel(/Al revés/)).toHaveValue('es hija de');
  await expectForEveryone(page);
  await page.getByLabel(/Al revés/).fill('es hijo de');
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(node(page, 'Sir Aldric')).toBeVisible();
  expect(story.ties.at(-1)).toMatchObject({
    ...{ from: { page: 'tomas' }, to: { character: ALDRIC }, kind: 'FAMILY' },
    ...{ words: 'es el padre de', back: 'es hijo de' },
    backstage: { readers: { everybody: false, players: [] } },
  });

  await page.getByRole('button', { name: 'Cambiar la relación: es el padre de' }).click();
  await page.getByRole('button', { name: 'Borrarla' }).click();
  await expect(node(page, 'Sir Aldric')).toHaveCount(0);
});

test('a player writes about their character, and says who can know it', async ({ page }) => {
  const { story } = await open(page, jon, `/personaje/${ALDRIC}`);
  await page.getByRole('button', { name: '+ Relación' }).click();
  await page.getByLabel('Qué tiene que ver Sir Aldric con lo otro').fill('desconfía de');
  await page.getByLabel('Con quién o con qué').fill('Tomás');
  await expect(page.getByText('Así solo lo sabéis tu DM y tú.')).toBeVisible();
  await page.getByLabel('Que lo sepan los demás jugadores').check();
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(page.getByRole('dialog')).toBeHidden();
  expect(story.ties.at(-1)).toMatchObject({
    ...{ from: { character: ALDRIC }, to: { page: 'tomas' }, words: 'desconfía de' },
    backstage: { readers: { everybody: true, players: [] } },
  });
});
