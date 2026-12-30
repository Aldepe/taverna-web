import { expect, test } from '@playwright/test';
import { expectForEveryone } from './for-everyone';
import { nerea, pretend, Refusal } from './pretend-taverna';

test('somebody signs in and comes back to the page they wanted', async ({ page }) => {
  const answers = {
    'GET /session': { firstAccount: false },
    'POST /session': new Refusal(401, 'WRONG_CREDENTIALS') as unknown,
    'GET /account/sessions': [],
  };
  await pretend(page, answers);
  await page.goto('/cuenta');
  await expect(page).toHaveURL('/entrar');

  await page.getByLabel('Correo electrónico').fill('nerea@example.com');
  await page.getByLabel('Contraseña', { exact: true }).fill('no me acuerdo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no son correctos.');

  answers['POST /session'] = nerea;
  await page.getByLabel('Contraseña', { exact: true }).fill('un mimic en el desván');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  await expect(page).toHaveURL('/cuenta');
  await expect(page.getByRole('heading', { name: 'Nerea', exact: true })).toBeFocused();
});

test('the first person of all opens the first account', async ({ page }) => {
  await pretend(page, { 'GET /session': { firstAccount: true }, 'POST /sign-ups': {} });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'La primera cuenta' })).toBeVisible();
  await page.getByLabel('Correo electrónico').fill('nerea@example.com');
  await page.getByRole('button', { name: 'Enviarme el enlace' }).click();

  await expect(page.getByRole('status')).toContainText('Hemos escrito a nerea@example.com');
});

test('without a mail account, nobody waits for any message', async ({ page }) => {
  await pretend(page, {
    'GET /session': { firstAccount: true, sendsMail: false },
    'POST /sign-ups': { secret: 'secreto' },
    'POST /email-links/check': { purpose: 'CREATE_ACCOUNT', email: nerea.email },
    'POST /accounts': nerea,
    'GET /campaigns': [],
  });
  await page.goto('/contrasena');
  await expect(page.getByText('recover.bat')).toBeVisible();
  await expectForEveryone(page);

  await page.goto('/');
  await page.getByLabel('Correo electrónico').fill(nerea.email);
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByLabel('Tu nombre').fill('Nerea');
  await expectForEveryone(page);
  await page.getByLabel('Contraseña', { exact: true }).fill('un mimic en el desván');
  await page.getByRole('button', { name: 'Crear la cuenta' }).click();

  await expect(page).toHaveURL('/campanas');
});

test('the link of a message works in a browser that has never been here', async ({ page }) => {
  await pretend(page, {
    'GET /session': { firstAccount: false },
    'POST /email-links/check': { purpose: 'RESET_PASSWORD', email: nerea.email },
    'POST /password-resets/completion': null,
  });
  await page.goto('/contrasena#secreto');

  await page.getByLabel('Contraseña nueva').fill('tres tristes trasgos');
  await page.getByRole('button', { name: 'Cambiar la contraseña' }).click();

  await expect(page).toHaveURL('/entrar');
  await expect(page.getByRole('status')).toContainText('La contraseña ya está cambiada.');
});

test.describe('at night', () => {
  test.use({ colorScheme: 'light' });

  test('the page is already dark before the application starts', async ({ page }) => {
    await pretend(page, { 'GET /session': { firstAccount: false } });
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Cambiar a modo oscuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.route('**/main-*.js', (route) => route.abort());
    await page.reload();

    const background = () => getComputedStyle(document.documentElement).backgroundColor;
    expect(await page.evaluate(background)).toBe('rgb(22, 20, 28)');
  });
});
