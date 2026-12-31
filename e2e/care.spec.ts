import { expect, test } from '@playwright/test';
import { expectForEveryone } from './for-everyone';
import { openCampaign } from './pretend-campaign';
import { Answers, campaign, nerea, pretend, Refusal } from './pretend-taverna';

const here = `/campaigns/${campaign.id}`;
const HOUR = 3_600_000;
const GB = 1024 ** 3;
const speed = { answers: 40, half: 18, most: 64, slow: 180 };
const contents = { pages: 51, maps: 4, images: 12, characters: 3, ties: 21, notes: 48 };

const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

/** A day with an evening in it, and a night when it was closed. */
const lastDay = Array.from({ length: 24 * 12 }, (_, i) => 24 - i / 12)
  .filter((hours) => hours > 16 || hours < 9)
  .map((hours) => {
    const isEvening = hours < 4;
    return {
      at: ago(hours),
      speed: { ...speed, half: isEvening ? 24 : 9, most: isEvening ? 90 : 30 },
      here: isEvening ? 5 : 0,
      messages: 90,
      failures: Math.round(hours * 12) === 30 ? 1 : 0,
    };
  });

const copy = (days: number, more: object = {}) => ({
  id: `copy-${days}`,
  madeAt: ago(days * 24 + 1),
  ...{ reason: 'EVENING', tried: true, bytes: 214 * 1024 ** 2, here: true, away: true },
  campaigns: [{ id: campaign.id, name: campaign.name, dm: 'Nerea' }],
  ...more,
});

const line = (id: number, what: string, more: object = {}) => ({
  ...{ id, what, who: 'Jon', campaign: '', fromOutside: true, times: 1 },
  ...{
    browser: 'Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile',
    at: ago(id),
    lastAt: ago(id),
  },
  ...more,
});

/** Everything that the keeper can see, with something of each. */
const taverna = (): Answers => ({
  'GET /session': {
    account: { ...nerea, keeper: true },
    ...{ firstAccount: false, sendsMail: false, version: '1.0.0' },
  },
  'GET /status': {
    ...{ version: '1.0.0', starts: 7, firstStartedAt: ago(900), startedAt: ago(30) },
  },
  'GET /status/troubles': [{ kind: 'FAILURES' }],
  'GET /status/details': {
    now: {
      ...{ speed, processor: 4, memory: 312 * 1024 ** 2, mostMemory: 512 * 1024 ** 2 },
      ...{ freeDisk: 183 * GB, wholeDisk: 476 * GB, database: 3.2, databaseSize: 18 * 1024 ** 2 },
    },
    lastDay,
    people: [
      { account: '1', name: 'Jon', browser: 'Chrome/143 Windows', frames: 58, delay: 35 },
      { account: '2', name: 'Lucía', browser: 'Android Chrome/143', frames: 14, delay: 60 },
    ],
    falls: [{ at: ago(60), backAt: ago(59.9) }],
    outside: { at: ago(0.05), milliseconds: 90 },
  },
  'GET /copies': {
    ...{ possible: true, busy: false, otherPlace: 'C:\\Users\\nerea\\OneDrive\\Taverna' },
    copies: [copy(0), copy(1, { away: false }), copy(3), copy(4)],
  },
  'GET /failures': [
    {
      ...{ code: 'K7F2', side: 'SERVER', doing: 'POST /api/v1/campaigns/{id}/token-images' },
      ...{ message: 'java.io.IOException: No space left', trace: 'at DiskImageFiles.write' },
      ...{ browser: '', who: 'Jon', firstAt: ago(4), lastAt: ago(2), times: 3, seen: false },
    },
  ],
  'GET /logbook': {
    lines: [
      line(1, 'CAME_IN'),
      line(2, 'THROWN_AWAY', {
        who: 'Nerea',
        kind: 'MAP',
        about: 'La costa',
        campaign: campaign.name,
      }),
      line(3, 'WRONG_PASSWORD', { times: 7 }),
      line(30, 'JOINED', { who: 'Lucía', campaign: campaign.name }),
    ],
    more: true,
  },
});

test('whoever has Taverna in their PC sees how it is going', async ({ page }) => {
  await pretend(page, taverna());
  await page.goto('/estado');

  await expect(page.getByRole('heading', { name: 'Cómo va Taverna' })).toBeVisible();
  await expect(page.getByText('Algo ha fallado')).toBeVisible();
  await expect(page.getByText('Alguien ha fallado la contraseña de Jon 7 veces')).toBeVisible();
  await page.getByText('Ver los números').click();
  await page.getByText('Ver todas').click();
  await page.waitForTimeout(1_500);
  await expectForEveryone(page);

  // The tables are open, and they are the widest thing that there is on a phone.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.setViewportSize(size);

  // With the arrows, for whoever does not have a mouse.
  await page.getByRole('img', { name: /Lo que ha tardado/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.tip')).toContainText('dentro');
});

test('only one campaign comes back from the copy of another day', async ({ page }) => {
  const answers = taverna();
  await pretend(page, answers);
  await page.goto('/estado');
  await page.getByText('Ver todas').click();

  answers[`POST /copies/copy-3/campaigns/${campaign.id}`] = null;
  const shelf = answers['GET /copies'] as object;
  await page.getByRole('row').nth(3).getByRole('button', { name: campaign.name }).click();
  await expect(page.getByRole('dialog')).toContainText('como una campaña nueva de Nerea');
  answers['GET /copies'] = { ...shelf, busy: true };
  await page.getByRole('button', { name: 'Recuperarla' }).click();
  await expect(page.getByText('Sacando la campaña de la copia')).toBeVisible();

  const recovery = { name: campaign.name, dm: 'Nerea', campaign: '9', why: '', at: ago(0) };
  answers['GET /copies'] = { ...shelf, recovery };
  await expect(page.getByText('«La sombra del faro» ha vuelto')).toBeVisible();
});

test('a campaign goes away in a file', async ({ page }) => {
  const name = 'La sombra del faro 2026-12-31.taverna';
  const { answers } = await openCampaign(page, '/jugadores');
  answers[`POST ${here}/files`] = { id: 'f1', name, bytes: 224_395_264, contents };
  await page.route('**/api/v1/campaign-files/f1', (route) =>
    route.fulfill({
      body: 'PK',
      headers: { 'content-disposition': `attachment; filename="${name}"` },
      contentType: 'application/octet-stream',
    }),
  );

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Guardar una copia' }).click();
  await expect(page.getByRole('heading', { name: 'Guardando la campaña' })).toBeVisible();

  expect((await download).suggestedFilename()).toBe(name);
  await expect(page.getByRole('heading', { name: 'Está guardada' })).toBeVisible();
  await page.waitForTimeout(600);
  await expectForEveryone(page);
  await page.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('a campaign comes in a file, after saying what is in it', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { account: nerea, firstAccount: false },
    'GET /campaigns': [
      {
        id: '8',
        name: 'Mil y una deudas',
        description: '',
        role: 'PLAYER',
        dm: 'Iker',
        players: 3,
      },
    ],
    'POST /campaign-files': new Refusal(422, 'FILE_NOT_VALID'),
  };
  await pretend(page, answers);
  await page.goto('/campanas');
  await page.getByRole('button', { name: 'Traer una campaña' }).click();
  await expectForEveryone(page);
  const file = { name: 'faro.taverna', mimeType: '', buffer: Buffer.from('PK') };
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByRole('alert')).toContainText('no es una campaña guardada con Taverna');

  answers['POST /campaign-files'] = {
    ...{ id: 'f2', name: campaign.name, savedAt: '2026-12-31T20:20:00Z', ours: true, contents },
    people: [
      { name: 'Nerea', dm: true, comesBack: false },
      { name: 'Jon', dm: false, comesBack: true },
      { name: 'Marta', dm: false, comesBack: false },
    ],
  };
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByText('Vuelve con su personaje y sus notas.')).toBeVisible();
  await page.waitForTimeout(1_200);
  await expectForEveryone(page);

  await page.getByRole('button', { name: 'Dejarlo' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('what has been deleted comes back', async ({ page }) => {
  const thing = (id: string, kind: string, name: string) => ({
    ...{ id, kind, name, by: 'Nerea', deletedAt: ago(50), until: ago(-600) },
  });
  const { answers } = await openCampaign(page, '');
  answers[`GET ${here}/trash`] = [
    thing('a', 'PAGE', 'La taberna del Ancla Rota'),
    thing('b', 'MAP', 'La costa'),
    thing('c', 'CHARACTER', 'Sir Aldric'),
  ];
  await page.getByRole('link', { name: 'Papelera' }).click();
  await expect(page.getByText('Sir Aldric')).toBeVisible();
  await page.waitForTimeout(1_200);
  await expectForEveryone(page);

  answers['POST /trash/b/return'] = null;
  answers[`GET ${here}/trash`] = [thing('a', 'PAGE', 'La taberna del Ancla Rota')];
  await page.getByRole('button', { name: 'Devolver La costa' }).click();
  await expect(page.getByText('La costa')).toBeHidden();
});

test('when Taverna closes, the page says so and waits', async ({ page }) => {
  const { answers, live } = await openCampaign(page);
  const session = answers['GET /session'];
  live.says({ type: 'CLOSING', at: new Date(Date.now() + 42_000).toISOString(), comesBack: false });
  await expect(page.getByText(/Taverna se apaga en 4\d s/)).toBeVisible();

  answers['GET /session'] = new Refusal(502);
  await live.putOut();
  await expect(page.getByRole('heading', { name: 'Taverna se ha apagado' })).toBeVisible({
    timeout: 15_000,
  });
  await expectForEveryone(page);

  answers['GET /session'] = session;
  live.light();
  await expect(page.getByRole('heading', { name: 'Taverna se ha apagado' })).toBeHidden({
    timeout: 20_000,
  });
});
