import { expect, test } from '@playwright/test';
import { expectForEveryone } from './for-everyone';
import { jon, PICTURE, sitDown, token } from './pretend-table';

const aldric = () => token('aldric', 'Sir Aldric', 8, 8, { owner: jon.id });
const dragon = () => token('dragon', 'Dragón verde', 14, 5);

// Without a graphics card, the processor has to draw the map, and it notices how many pixels there are.
test.use({ contextOptions: { reducedMotion: 'reduce' }, deviceScaleFactor: 1 });
test.slow();

test('a token goes where it is left, and back when it is undone', async ({ page }) => {
  const table = await sitDown(page, { me: jon, tokens: [aldric(), dragon()] });
  await table.ready();
  const mine = page.getByRole('button', { name: /^Sir Aldric/ });

  await table.drag([8, 8], [11, 7]);
  await expect(mine).toHaveAccessibleName('Sir Aldric, columna 11, fila 7, de Jon');
  expect(table.commands[0]).toEqual({ type: 'TAKE_TOKEN', token: 'aldric' });
  expect(table.commands.at(-1)).toMatchObject({ type: 'MOVE_TOKEN', x: 1050, y: 650 });

  await page.keyboard.press('Control+Z');
  await expect(mine).toHaveAccessibleName('Sir Aldric, columna 8, fila 8, de Jon');

  // The dragon is not his, so what moves is the map.
  const before = table.commands.length;
  await table.drag([14, 5], [16, 5]);
  expect(table.commands).toHaveLength(before);
});

test('what the others do is seen at once', async ({ page }) => {
  const table = await sitDown(page, { tokens: [aldric()] });

  table.says({ type: 'TOKEN_HELD', token: 'aldric', x: 1000, y: 800 });
  await expect(page.locator('.label')).toContainText('Sir Aldric');
  await expect(page.locator('.label')).toContainText('Jon');

  const moved = { ...aldric(), x: 1950, y: 1050, version: 1 };
  table.says({ type: 'TOKEN', token: moved });
  table.says({ type: 'TOKEN_LET_GO', token: 'aldric' });
  await expect(
    page.getByRole('button', { name: /^Sir Aldric, columna 20, fila 11/ }),
  ).toBeAttached();
  await expect(page.locator('.label')).toBeHidden();

  table.says({ type: 'POINTED', x: 250, y: 350 });
  await expect(page.getByText('Jon señala columna 3, fila 4.')).toBeAttached();
});

test('everything can be done without a mouse', async ({ page }) => {
  const table = await sitDown(page, { tokens: [aldric(), dragon()] });
  await table.ready();

  await page.getByRole('application', { name: 'El mapa' }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: /^Sir Aldric/ })).toHaveAccessibleName(
    'Sir Aldric, columna 9, fila 9, de Jon',
  );

  await page.keyboard.press('Tab');
  await page.keyboard.press('r');
  await expect
    .poll(() => table.commands.at(-1))
    .toMatchObject({ type: 'TURN_TOKEN', rotation: 45 });

  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Medir' })).toHaveAttribute('aria-pressed', 'true');
});

test('a player draws only when the DM lets them', async ({ page }) => {
  const table = await sitDown(page, { me: jon });
  await table.ready();
  const draw = page.getByRole('button', { name: 'Dibujar' });

  await draw.click({ force: true });
  await expect(page.getByText('Ahora solo dibuja tu DM.')).toBeVisible();

  table.says({
    ...{ type: 'TABLE', map: '55555555-0000-4000-8000-000000000001', playersDraw: true },
    healthShown: { enemies: 'WORD', companions: 'WORD' },
  });
  await expect(draw).not.toHaveAttribute('aria-disabled');
  await draw.click();
  await page.getByRole('radio', { name: 'Rectángulo' }).check({ force: true });
  await page.getByRole('radio', { name: 'Azul' }).check({ force: true });
  await table.drag([13, 9], [16, 11]);

  await expect
    .poll(() => table.commands.at(-1))
    .toMatchObject({
      type: 'DRAW',
      kind: 'RECTANGLE',
      colour: 'BLUE',
      points: [1250, 850, 1550, 1050],
    });
});

test('the DM changes a token, and sees when it was not possible', async ({ page }) => {
  const table = await sitDown(page, { tokens: [dragon()] });
  await table.ready();
  const seat = await table.seat(14, 5);
  await page.mouse.click(seat.x, seat.y);

  await page.getByText('Quién la lleva y cómo es').click();
  await page.getByLabel('La lleva').selectOption('Jon');
  await expect(page.getByRole('button', { name: /^Dragón verde/ })).toHaveAccessibleName(/de Jon$/);

  table.judge = () => 'TOKEN_CHANGED';
  await page.getByLabel('Tamaño').selectOption('Enorme (3 × 3)');
  await expect(page.getByText('Alguien ha sido más rápido con esta ficha.')).toBeVisible();
  await expect(page.getByLabel('Tamaño')).toHaveValue('1');
});

test('a cut is told, and it goes by itself', async ({ page }) => {
  const table = await sitDown(page);

  await table.cut();
  const notice = page.getByText('Se ha cortado la conexión.');
  await expect(notice).toBeVisible();
  await expect(notice).toBeHidden({ timeout: 15_000 });
});

test('the map can be a model on a table, and the browser remembers it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', ({ message }) => problems.push(message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  const table = await sitDown(page, { tokens: [aldric()] });
  await table.ready();

  await page.getByRole('button', { name: 'Ver como Maqueta' }).click();
  await expect(page.getByRole('link', { name: 'Volver a la campaña' }).first()).toBeVisible();
  await page.reload();

  await expect(page.getByRole('button', { name: 'Ver como Página' })).toBeVisible();
  await table.ready();
  await expectForEveryone(page);
  expect(problems).toEqual([]);
});

test('an empty table says what to do', async ({ page }) => {
  await sitDown(page, { empty: true });
  await expect(page.getByRole('heading', { name: 'La mesa está vacía' })).toBeVisible();

  await page.getByRole('button', { name: 'Ver los mapas' }).click();
  await page.getByRole('button', { name: 'La cueva' }).click();
  await expect(page.getByRole('heading', { name: 'La cueva' })).toBeVisible();
  await expect(page.getByText('Este mapa solo lo ves tú.')).toBeVisible();
});

for (const panel of ['Dibujar', 'Borrar', 'Fichas', 'Mapas', 'Cuadrícula']) {
  test(`everyone can use the table with «${panel}» open`, async ({ page }) => {
    const table = await sitDown(page, { tokens: [aldric()] });
    await table.ready();
    await page.getByRole('button', { name: panel }).click();
    await expect(page.getByRole('heading', { name: panel })).toBeVisible();

    await expectForEveryone(page);
  });
}

test('each shape is drawn in its way', async ({ page }) => {
  const table = await sitDown(page);
  await table.ready();
  await page.getByRole('button', { name: 'Dibujar' }).click();
  const choose = (name: string) => page.getByRole('radio', { name }).check({ force: true });
  const touch = async (column: number, row: number) => {
    const { x, y } = await table.seat(column, row);
    await page.mouse.click(x, y);
    // So that it is not taken as the second touch of the one before.
    await page.waitForTimeout(400);
  };
  const last = () => expect.poll(() => table.commands.at(-1));

  await choose('Polígono');
  await touch(13, 9);
  await touch(16, 9);
  await touch(16, 12);
  await page.keyboard.press('Enter');
  await last().toMatchObject({ kind: 'POLYGON', points: [1250, 850, 1550, 850, 1550, 1150] });

  await choose('Flecha');
  await table.drag([18, 3], [20, 5]);
  await last().toMatchObject({ kind: 'ARROW', points: [1750, 250, 1950, 450] });

  await choose('Texto');
  await touch(18, 8);
  await page.getByLabel('Texto para el mapa').fill('Aquí hay tiburones');
  await page.keyboard.press('Enter');
  await last().toMatchObject({ kind: 'TEXT', words: 'Aquí hay tiburones' });

  await page.getByRole('button', { name: 'Borrar' }).click();
  await table.drag([17, 4], [21, 4]);
  await last().toMatchObject({ type: 'ERASE' });
});

test('a slow device does not lose what is begun right after choosing a tool', async ({ page }) => {
  const table = await sitDown(page);
  await table.ready();
  await page.getByRole('button', { name: 'Dibujar' }).click();
  const { x, y } = await table.seat(18, 8);

  // Both things arrive together, before the page has had time to do anything with the first one.
  await page.getByRole('radio', { name: 'Texto' }).evaluate(
    (text, at) => {
      (text as HTMLInputElement).click();
      const map = document.querySelector('.surface canvas')!;
      const finger = { ...at, bubbles: true, pointerId: 1, isPrimary: true };
      map.parentElement!.setPointerCapture = () => undefined;
      map.dispatchEvent(new PointerEvent('pointerdown', finger));
      map.dispatchEvent(new PointerEvent('pointerup', finger));
    },
    { clientX: x, clientY: y },
  );

  await expect(page.getByLabel('Texto para el mapa')).toBeFocused();
});

test('two fingers bring the map nearer, whatever the tool is', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'It needs fingers');
  const table = await sitDown(page, { tokens: [dragon()] });
  await table.ready();
  const { x, y } = await table.seat(14, 5);
  await page.touchscreen.tap(x, y);
  const label = page.locator('.label');
  const before = (await label.boundingBox())!;

  await page.getByRole('button', { name: 'Medir' }).click();
  table.says({ type: 'TOKEN_HELD', token: 'dragon', x: 1350, y: 450 });
  const devtools = await page.context().newCDPSession(page);
  const middle = await table.seat(12, 8);
  const fingers = (apart: number) => [
    { x: middle.x - apart, y: middle.y },
    { x: middle.x + apart, y: middle.y },
  ];
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: object[]) =>
    devtools.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints as never });
  await send('touchStart', fingers(60));
  await send('touchMove', fingers(90));
  await send('touchMove', fingers(120));
  await send('touchEnd', []);

  // It was at the right of the fingers and over them, and now it is twice as far from them.
  await expect
    .poll(async () => (await label.boundingBox())!.x - before.x)
    .toBeGreaterThan(before.x - middle.x);
  expect(table.commands).toEqual([]);
});

test('the DM uploads a map and an image for a token', async ({ page }) => {
  const table = await sitDown(page);
  await table.ready();
  const sent: string[] = [];
  const answer = (address: string, body: object) =>
    page.route(`**${address}*`, async (route) => {
      const request = route.request();
      if (request.method() !== 'POST') {
        return route.fallback();
      }
      sent.push(new URL(request.url()).search + request.postDataBuffer()!.toString('latin1'));
      return route.fulfill({ json: body });
    });
  await answer('/maps', { id: '55555555-0000-4000-8000-000000000002' });
  await answer('/token-images', { id: '4' });
  const picture = (name: string) => ({ name, mimeType: 'image/png', buffer: PICTURE });

  await page.getByRole('button', { name: 'Mapas' }).click();
  await page.getByRole('button', { name: 'Subir un mapa' }).click();
  await page.getByLabel('Elegir una imagen').setInputFiles(picture('cueva_del_faro [8x5].png'));
  await expect(page.getByLabel('Nombre').last()).toHaveValue('Cueva del faro');
  await expect(page.getByLabel('Casillas a lo ancho', { exact: true })).toHaveValue('8');
  await page.getByRole('button', { name: 'Subir el mapa' }).click();
  // It opens by itself, and the players do not know yet.
  await expect(page.getByRole('heading', { name: 'La cueva' })).toBeVisible();
  await expect(page.getByText('Este mapa solo lo ves tú.')).toBeVisible();
  expect(sent[0]).toContain('"name":"Cueva del faro"');

  await page.getByRole('button', { name: 'Fichas' }).click();
  await page.getByRole('button', { name: 'Subir una imagen' }).click();
  await page.getByLabel('Elegir una imagen').setInputFiles(picture('trasgo.png'));
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(sent[1]).toMatch(/^\?name=Trasgo/);
});
