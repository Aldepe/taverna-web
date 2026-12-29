import { expect, Page, test } from '@playwright/test';
import { expectForEveryone } from './for-everyone';
import { elvira, jon, lighthouse, openCampaign, PICTURE } from './pretend-campaign';
import { campaign } from './pretend-taverna';

const here = `/campanas/${campaign.id}`;

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const pages: [string, { id: string; name: string }?][] = [
  [''],
  ['/pagina/door'],
  [`/pagina/${elvira}`],
  ['/pagina/four'],
  ['/pagina/quest'],
  ['/personajes'],
  ['/secretos'],
  ['/notas'],
  ['/jugadores'],
  ['', jon],
  ['/pagina/door', jon],
  ['/pagina/quest', jon],
  ['/notas', jon],
];

for (const [address, me] of pages) {
  test(`everyone can use ${address || 'the summary'}${me ? ' as a player' : ''}`, async ({
    page,
  }) => {
    await openCampaign(page, address, { me });
    // The editors come a bit later.
    await page.waitForLoadState('networkidle');

    await expectForEveryone(page);
  });
}

/** What has been written in a piece of the scene, as it is saved. */
const saved = (story: ReturnType<typeof lighthouse>, id: string) =>
  story.page('door')!.pieces.find((piece) => piece.id === id)!.text;

test('a text looks as it will be while the DM writes it', async ({ page }) => {
  const { story } = await openCampaign(page, '/pagina/door');
  await page.getByRole('button', { name: 'Texto', exact: true }).click();
  const box = page.getByRole('textbox', { name: 'Texto para los jugadores' }).last();
  await expect(box).toBeFocused();

  await page.keyboard.type('Dentro huele a sal. ');
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.type('Nadie');
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.type(' contesta a @elv');
  await expect(page.getByRole('option', { name: /Una mujer empapada/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.type('.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- una llave');
  await page.keyboard.press('Enter');
  await page.keyboard.type('una vela');

  const written = story.page('door')!.pieces.at(-1)!.id;
  await expect
    .poll(() => saved(story, written))
    .toBe(
      `Dentro huele a sal. **Nadie** contesta a [Una mujer empapada](page:${elvira}).\n\n- una llave\n- una vela`,
    );
  await expect(page.getByText('Guardado')).toBeVisible();
  await expect(box.locator('strong')).toHaveText('Nadie');
  await expect(box.locator('li')).toHaveCount(2);
});

test('something is linked without leaving the keyboard', async ({ page }) => {
  const { story } = await openCampaign(page, '/pagina/light');

  await page.getByRole('button', { name: 'Enlace', exact: true }).press('Enter');
  await expect(page.getByRole('textbox', { name: 'Quién o qué' })).toBeFocused();
  await page.keyboard.type('elv');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('dialog')).toBeHidden();
  expect(story.page('light')!.pieces).toMatchObject([{ kind: 'LINK', link: elvira }]);
});

test('a new page is waiting for its name', async ({ page }) => {
  const { story } = await openCampaign(page, '/pagina/door');

  await page.getByRole('button', { name: '+ Escena' }).last().click();
  await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toBeFocused();
  await page.keyboard.type('La cueva');
  await page.keyboard.press('Enter');

  await expect.poll(() => story.pages.at(-1)!.cover.title).toBe('La cueva');
});

test('what is written while there is no connection is saved when it comes back', async ({
  page,
}) => {
  const { story, answers } = await openCampaign(page, '/pagina/door');
  const write = `PUT /campaigns/${campaign.id}/pages/door/pieces/aloud`;
  let cut = true;
  await page.route(`**/pages/door/pieces/aloud`, (route) =>
    cut ? route.abort('connectionrefused') : route.fallback(),
  );
  expect(answers[write]).toBeUndefined();

  await page.getByRole('textbox', { name: 'Texto para los jugadores' }).first().click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' Y hace frío.');
  await expect(page.getByText('Sin conexión. Se guardará al volver')).toBeVisible();
  cut = false;

  await expect(page.getByText('Guardado')).toBeVisible();
  expect(saved(story, 'aloud')).toBe('La puerta está **abierta**. Y hace frío.');
});

async function drag(page: Page, from: string, to: string): Promise<void> {
  const [a, b] = await Promise.all(
    [from, to].map((what) => page.locator(what).first().boundingBox()),
  );
  await page.mouse.move(a!.x + a!.width / 2, a!.y + a!.height / 2);
  await page.mouse.down();
  await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height / 2, { steps: 8 });
  await page.mouse.move(b!.x + b!.width / 2, b!.y + b!.height, { steps: 4 });
  await page.mouse.up();
}

test('the pieces and the scenes change of place with the mouse', async ({ page }) => {
  const { story } = await openCampaign(page, '/pagina/door');
  const order = () => story.page('door')!.pieces.map(({ id }) => id);

  await page.locator('[data-sort=who]').hover();
  await drag(page, '[data-sort=who] .grip', '[data-sort=reply]');
  await expect.poll(order).toEqual(['aloud', 'steps', 'reply', 'who', 'letter', 'dead', 'stairs']);

  // From one chapter to another.
  await drag(page, 'nav [data-sort=light] .grip', 'nav [data-sort=tavern]');
  await expect.poll(() => story.page('light')!.cover.parent).toBe('one');
});

test('a picture is made lighter before it goes', async ({ page }) => {
  await openCampaign(page, '/pagina/light');
  const [sent] = await Promise.all([
    page.waitForRequest((request) => request.url().endsWith('/pages/light/picture')),
    page
      .getByLabel('Elegir una imagen', { exact: true })
      .setInputFiles({ name: 'faro.png', mimeType: 'image/png', buffer: PICTURE }),
  ]);

  const body = sent.postDataBuffer()!.toString('latin1');
  expect(body).toContain('name="image"');
  expect(body).toContain('name="small"');
});

test('anything can be found from the keyboard', async ({ page }) => {
  const { answers } = await openCampaign(page);
  answers[`GET /campaigns/${campaign.id}/search`] = [
    { page: elvira, words: [{ text: 'Cuida el ' }, { text: 'faro', wanted: true }, { text: '.' }] },
    { note: 'old11', words: [{ text: 'Andando.' }] },
  ];

  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('combobox', { name: 'Qué buscas' })).toBeFocused();
  await page.keyboard.type('faro');
  await expect(page.getByRole('option')).toHaveCount(2);
  await expectForEveryone(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(`${here}/notas#note-old11`);
  await expect(page.locator('#note-old11')).toBeInViewport();
});

test('the names lead from one page to another, and back', async ({ page }) => {
  await openCampaign(page, '/pagina/door');

  await page.getByRole('link', { name: 'Elvira, la farera' }).first().click();
  await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue(
    'Elvira, la farera',
  );
  await page.goBack();
  await expect(page).toHaveURL(`${here}/pagina/door`);
});

test.describe('in a phone', () => {
  test.use({ viewport: { width: 390, height: 780 } });

  test('the index is out of the way until somebody wants it', async ({ page }) => {
    await openCampaign(page, '/pagina/door');
    const index = page.getByRole('navigation', { name: 'Índice de la campaña' });
    await expect(index).toBeHidden();

    await page.getByRole('button', { name: 'Índice', exact: true }).click();
    await expect(index).toBeVisible();
    await expectForEveryone(page);
    await index.getByRole('link', { name: 'Arriba, la luz' }).click();

    await expect(index).toBeHidden();
    await expect(page).toHaveURL(`${here}/pagina/light`);
  });
});
