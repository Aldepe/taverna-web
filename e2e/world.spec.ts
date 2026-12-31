import { expect, Page, test } from '@playwright/test';
import { pin, route } from '../src/testing/pretend-atlas';
import { everybody, piece, PretendStory } from '../src/testing/pretend-story';
import { expectForEveryone } from './for-everyone';
import { jon, openCampaign, PICTURE } from './pretend-campaign';
import { campaign, nerea } from './pretend-taverna';

test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });
test.slow();

/** A coast of 2400 by 1500 with a harbour, a lighthouse, a village without roads and a cave that nobody knows. */
function coast(me: { id: string }): PretendStory {
  const story = new PretendStory(me.id, me.id === nerea.id)
    .add('PLACE', 'cape', 'Cabo Hondo', { readers: everybody })
    .add('PLACE', 'light', 'El faro', {
      ...{ readers: everybody, picture: '1' },
      pieces: [piece('TEXT', 'words', { text: 'Alumbra hacia tierra.', readers: everybody })],
    })
    .add('PLACE', 'salt', 'Las Salinas', { readers: everybody })
    .add('PLACE', 'sea', 'Mar de los Ahogados', { readers: everybody })
    .add('PLACE', 'cave', 'La cueva de la marea')
    .add('PERSON', 'elvira', 'Elvira', { readers: everybody })
    .tie('home', ['elvira', 'vive en', 'light'], { kind: 'WHERE', readers: everybody });
  story.atlas.with('coast', 'Costa de Sal', {
    kilometres: 240,
    pins: [
      pin('cape', 900, 1000, 'PORT', 3),
      pin('light', 1500, 500, 'LIGHTHOUSE', 3),
      pin('salt', 640, 1120, 'VILLAGE', 1),
      pin('sea', 1900, 950, 'REGION'),
      pin('cave', 1300, 750, 'CAVE'),
    ],
    routes: [route('road', ['cape', 'light'], [1200, 700])],
    banner: { x: 900, y: 1000, place: 'cape' },
  });
  return story;
}

async function openMap(page: Page, me: { id: string; name: string } = nerea, address = '') {
  const pieces: string[] = [];
  const opened = await openCampaign(page, `/mapa${address}`, { me, story: coast(me) });
  // The last one that says something about an address is the one that answers.
  await page.route(`**/campaigns/${campaign.id}/atlas/*/pieces/**`, (each) => {
    pieces.push(new URL(each.request().url()).pathname.split('/').slice(-2).join('/'));
    return each.fulfill({ body: PICTURE, contentType: 'image/png' });
  });
  await expect(page.locator('.place').first()).toBeVisible();
  // The names are where the places are once the picture is there.
  await expect.poll(() => spot(page, 'Cabo Hondo').then(({ y }) => y)).toBeGreaterThan(60);
  return { ...opened, atlas: opened.story.atlas, pieces };
}

const label = (page: Page, name: string) => page.locator('.place', { hasText: name }).first();
/** Where the drawing of a place is on the screen. */
async function spot(page: Page, name: string): Promise<{ x: number; y: number }> {
  const box = (await label(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y - 12 };
}

async function drag(page: Page, from: { x: number; y: number }, ...to: { x: number; y: number }[]) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const { x, y } of to) {
    await page.mouse.move(x, y, { steps: 8 });
  }
  await page.mouse.up();
}

const use = (page: Page, tool: string) =>
  page.getByRole('group', { name: 'Herramientas' }).getByRole('button', { name: tool }).click();
const wide = (page: Page) => page.viewportSize()!.width > 900;

for (const me of [nerea, jon]) {
  test(`everyone can use the map of the world as ${me.name}`, async ({ page }) => {
    await openMap(page, me);
    await expectForEveryone(page);

    await label(page, 'El faro').press('Enter');
    await expect(page.getByText('Alumbra hacia tierra.')).toBeVisible();
    await expectForEveryone(page);
  });
}

test('everyone can use what the DM has to prepare it', async ({ page }) => {
  await openMap(page);
  for (const tool of ['Lugares', 'Rutas', 'Niebla']) {
    await use(page, tool);
    await expectForEveryone(page);
  }
  await page.getByRole('button', { name: 'Este mapa' }).click();
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Otro mapa', exact: true }).click();
  await expectForEveryone(page);
});

test('touching a place opens what is known of it', async ({ page }) => {
  await openMap(page, jon);
  const { x, y } = await spot(page, 'El faro');

  await page.mouse.click(x, y);

  await expect(page.getByRole('heading', { name: 'El faro' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Elvira\s*vive en/ })).toBeVisible();
  await expect(page).toHaveURL(/lugar=light/);
  await expect(page.getByRole('button', { name: /Llevar al grupo/ })).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('cueva');
});

test('the DM puts a new place where they touch', async ({ page }) => {
  const { story, atlas } = await openMap(page);
  await use(page, 'Lugares');
  const { x, y } = await spot(page, 'Cabo Hondo');
  await page.mouse.click(x - 90, y);

  await page.getByLabel('Qué lugar es').fill('La Torre del Vigía');
  await expect(page.getByText('Se creará su página en la campaña.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Torre' })).toBeChecked();
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Ponerlo' }).click();

  await expect(label(page, 'La Torre del Vigía')).toBeVisible();
  const { cover } = story.pages.at(-1)!;
  expect(cover).toMatchObject({ kind: 'PLACE', title: 'La Torre del Vigía' });
  const put = atlas.maps[0].pins.at(-1)!;
  expect(put).toMatchObject({ place: cover.id, mark: 'TOWER', size: 2 });
  expect(put.x).toBeLessThan(900);
});

test('the DM moves a place and draws a road to it', async ({ page }) => {
  test.skip(!wide(page), 'It is the same with a finger, but there is less room to go around');
  const { atlas } = await openMap(page);
  await use(page, 'Lugares');
  const from = await spot(page, 'Las Salinas');
  await drag(page, from, { x: from.x + 100, y: from.y - 20 });
  await expect.poll(() => atlas.maps[0].pins.at(-1)).toMatchObject({ place: 'salt' });
  expect(atlas.maps[0].pins.at(-1)!.x).toBeGreaterThan(780);

  await use(page, 'Rutas');
  const [port, village] = [await spot(page, 'Cabo Hondo'), await spot(page, 'Las Salinas')];
  await drag(page, port, { x: (port.x + village.x) / 2, y: port.y - 40 }, village);

  await expect(page.getByRole('heading', { name: 'Cabo Hondo – Las Salinas' })).toBeVisible();
  await expect(page.getByText('A paso normal')).toBeVisible();
  const drawn = atlas.maps[0].routes.at(-1)!;
  expect(drawn).toMatchObject({ from: 'cape', to: 'salt', surface: 'LAND' });
  expect(drawn.bends.length).toBeGreaterThan(0);
  await page.getByRole('radio', { name: 'Por mar' }).check();
  await expect(page.getByText('en un velero')).toBeVisible();
});

test('the DM covers the lands, and the group uncovers them as it goes', async ({ page }) => {
  const { atlas } = await openMap(page);
  await use(page, 'Niebla');
  await page.getByRole('button', { name: 'Cubrir el mapa' }).click();
  await expect(page.getByRole('button', { name: 'Descubrir', exact: true })).toBeVisible();
  expect(atlas.cut.has('coast')).toBe(true);
  await expect(label(page, 'El faro')).toHaveAccessibleName(/los jugadores no lo ven/);
  await expectForEveryone(page);

  await page.getByRole('radio', { name: 'Mucho' }).check();
  await page.keyboard.press('v');
  await label(page, 'El faro').press('Enter');
  await page.getByRole('button', { name: /Llevar al grupo/ }).click();

  await expect.poll(() => atlas.maps[0].banner?.place).toBe('light');
  await expect(label(page, 'El faro')).not.toHaveAccessibleName(/los jugadores no lo ven/);
  await expect(label(page, 'El faro')).toHaveAccessibleName(/aquí está el grupo/);
});

test('a player only gets the lands that they know', async ({ page }) => {
  const images: string[] = [];
  page.on('request', (request) => images.push(new URL(request.url()).pathname));
  const { atlas, pieces } = await openMap(page, jon);
  atlas.answer('PUT', ['coast', 'pieces'], undefined);
  atlas.answer('PUT', ['coast', 'lands'], { reach: 200 });
  await expect(page.locator('.place')).toHaveCount(0);

  atlas.answer('PUT', ['coast', 'banner'], { place: 'cape' });

  await expect(label(page, 'Cabo Hondo')).toBeVisible();
  await expect(page.locator('.place')).toHaveCount(1);
  await expect.poll(() => [...new Set(pieces)].sort()).toEqual(['1/1', '1/2', '2/1', '2/2']);
  await expectForEveryone(page);
});

test('the map stands on the table with everything on it', async ({ page }) => {
  await openMap(page);

  await page.getByRole('button', { name: 'Recortable' }).click();

  await expect(page.locator('app-world-board')).toHaveClass(/tilted/);
  await expectForEveryone(page);
  const { x, y } = await spot(page, 'El faro');
  await page.mouse.click(x, y - 10);
  await expect(page.getByText('Alumbra hacia tierra.')).toBeVisible();
});
