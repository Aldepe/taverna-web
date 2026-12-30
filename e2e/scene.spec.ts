import { expect, Page, test } from '@playwright/test';
import { expectForEveryone } from './for-everyone';
import { jon, lighthouse } from './pretend-campaign';
import { PretendTable, sitDown, token } from './pretend-table';

const aldric = () => token('aldric', 'Sir Aldric', 8, 8, { owner: jon.id });

test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });
test.slow();

const sit = (page: Page, me?: typeof jon): Promise<PretendTable> =>
  sitDown(page, { me, tokens: [aldric()], story: lighthouse(me) });

test('the DM reads the script and shows the scene bit by bit', async ({ page }) => {
  const { story, answers } = await sit(page);
  const script = page.getByRole('region', { name: 'Guion' });
  const cinema = page.locator('app-cinema');

  await page.getByRole('button', { name: 'Guion, fichas y reglas' }).click();
  await script.getByRole('button', { name: 'Ir a otra escena, o terminar' }).click();
  await script.getByRole('button', { name: 'La puerta del faro', exact: true }).click();
  await expectForEveryone(page);

  await script.getByRole('button', { name: 'Poner en pantalla' }).click();
  await expect(cinema.getByRole('heading', { name: 'La puerta del faro' })).toBeVisible();
  await script.getByRole('button', { name: 'Mostrar: Elvira, la farera' }).click();
  await expect(cinema.getByRole('list', { name: 'En la escena' })).toContainText(
    'Una mujer empapada',
  );
  await script.getByRole('button', { name: /^Romper el sello/ }).click();
  await expect(cinema.getByRole('log')).toContainText('Está en la cala.');
  await expectForEveryone(page);

  await script.getByRole('button', { name: 'Ir al mapa' }).click();
  expect(answers).toHaveProperty([`PUT /campaigns/77777777-0000-4000-8000-000000000007/table/map`]);
  story.present();
  await expect(cinema).toBeHidden();
  await expect(page.getByRole('button', { name: 'Medir' })).toBeVisible();
});

test('a player sees each thing when the DM shows it', async ({ page }) => {
  const { story } = await sit(page, jon);
  const cinema = page.locator('app-cinema');

  story.present('door');
  await expect(cinema.getByRole('log')).toContainText('La puerta está abierta.');
  await expect(cinema).not.toContainText('girado');

  story.show('door', 'letter');
  const letter = page.getByRole('dialog', { name: 'Lo que te enseñan' });
  await expect(letter).toContainText('Noche primera.');
  await expectForEveryone(page);
  await page.keyboard.press('Escape');
  await expect(letter).toBeHidden();
  await expectForEveryone(page);

  // It stays at hand, and whoever uses the keyboard goes on from where they were.
  const kept = page.getByRole('button', { name: 'El cuaderno del faro' });
  await kept.press('Enter');
  await expect(letter).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(kept).toBeFocused();
});

test('a cut is noticed also during a scene', async ({ page }) => {
  const table = await sit(page, jon);
  table.story.present('door');
  await expect(page.locator('app-cinema')).toBeVisible();
  await page.routeWebSocket('**/api/v1/live', (socket) => socket.close({ code: 1011 }));

  await table.cut();

  const notice = page.getByText('Se ha cortado la conexión');
  await expect(notice).toBeVisible();
  const isOnTop = await notice.evaluate((it) => {
    const { x, y, width, height } = it.getBoundingClientRect();
    return it.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
  expect(isOnTop).toBe(true);
});

test('something held up over the map does not take the token from the hand', async ({ page }) => {
  const table = await sit(page, jon);
  await table.ready();
  const [from, to] = [await table.seat(8, 8), await table.seat(11, 7)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });

  table.story.show('book');
  await expect(page.getByRole('dialog', { name: 'Lo que te enseñan' })).toBeVisible();
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();

  await expect
    .poll(() => table.commands.at(-1))
    .toMatchObject({ type: 'MOVE_TOKEN', x: 1050, y: 650 });
  await page.getByRole('button', { name: 'Dejarlo' }).click();
  await expect(
    page.getByRole('button', { name: /^Sir Aldric, columna 11, fila 7/ }),
  ).toBeAttached();
});
