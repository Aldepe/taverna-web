import { expect, test } from '@playwright/test';
import { Answers, campaign, invitation, lucia, nerea, pretend } from './pretend-taverna';

const here = `/campanas/${campaign.id}`;

test('a DM creates a campaign and copies the link for the players', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { account: nerea, firstAccount: false },
    'GET /campaigns': [],
    'POST /campaigns': { id: campaign.id },
    [`GET /campaigns/${campaign.id}`]: campaign,
    [`POST /campaigns/${campaign.id}/invitation`]: invitation,
  };
  await pretend(page, answers);
  // As in a tablet that enters over plain HTTP, where the browser does not offer the clipboard.
  await page.addInitScript(() =>
    Object.defineProperty(window, 'isSecureContext', { value: false }),
  );
  await page.goto('/');

  await page.getByRole('button', { name: 'Crear una campaña' }).click();
  await page.getByLabel('Nombre').fill('La sombra del faro');
  await page.getByRole('button', { name: 'Crear la campaña' }).click();
  await expect(page).toHaveURL(here);

  answers[`GET /campaigns/${campaign.id}`] = { ...campaign, invitation };
  await page.getByRole('button', { name: 'Crear el enlace' }).click();
  await page.getByRole('button', { name: 'Copiar' }).click();
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible();

  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByLabel('Nombre').fill('');
  await page.keyboard.press('ControlOrMeta+V');
  await expect(page.getByLabel('Nombre')).toHaveValue(invitation.link);
});

test('somebody new opens the link and ends up in the campaign', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { firstAccount: false },
    'POST /invitations/preview': { campaign: campaign.name, dm: 'Nerea' },
    'POST /sign-ups': null,
    'POST /email-links/check': { purpose: 'CREATE_ACCOUNT', email: lucia.email },
    'POST /accounts': lucia,
    'POST /invitations/acceptance': { campaign: campaign.id },
    [`GET /campaigns/${campaign.id}`]: { ...campaign, role: 'PLAYER' },
  };
  await pretend(page, answers);
  await page.goto('/unirse#secreto');
  await expect(page.getByRole('heading', { name: campaign.name })).toBeVisible();
  await page.getByLabel('Correo electrónico').fill(lucia.email);
  await page.getByRole('button', { name: 'Enviarme el enlace' }).click();
  await expect(page.getByRole('status')).toContainText('Mira tu correo');

  // The link of the message opens another tab.
  await page.goto('/cuenta-nueva#del-correo.secreto');
  await page.getByLabel('Tu nombre').fill('Lucía');
  await page.getByLabel('Contraseña', { exact: true }).fill('tres tristes trasgos');
  await page.getByRole('button', { name: 'Crear la cuenta' }).click();

  await expect(page).toHaveURL(here);
  await expect(page.getByRole('button', { name: 'Dejar la campaña…' })).toBeVisible();
});

test('a campaign is only deleted after writing its name', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { account: nerea, firstAccount: false },
    'GET /campaigns': [],
    [`GET /campaigns/${campaign.id}`]: campaign,
  };
  await pretend(page, answers);
  await page.goto(here);

  await page.getByRole('button', { name: 'Borrar la campaña…' }).click();
  await page.getByLabel('Escribe «La sombra del faro»').fill('La sombra');
  await page.getByRole('button', { name: 'Borrar para siempre' }).click();
  await expect(page.getByText('No coincide con el nombre de la campaña.')).toBeVisible();

  answers[`DELETE /campaigns/${campaign.id}`] = null;
  await page.getByLabel('Escribe «La sombra del faro»').fill('La sombra del faro');
  await page.getByRole('button', { name: 'Borrar para siempre' }).click();
  await expect(page).toHaveURL('/campanas');
});
