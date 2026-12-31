import { expect, Page, test } from '@playwright/test';
import { PretendStory } from '../src/testing/pretend-story';
import { connect } from './pretend-live';
import {
  Answers,
  campaign,
  invitation,
  jon,
  lucia,
  nerea,
  pretend,
  Refusal,
} from './pretend-taverna';

const here = `/campanas/${campaign.id}`;
const players = `${here}/jugadores`;

/** Opens what somebody has inside a campaign, which also needs its story. */
async function pretendAll(page: Page, answers: Answers, dm = true): Promise<void> {
  await pretend(page, answers, new PretendStory(nerea.id, dm));
  await connect(page, []);
}

test('a DM creates a campaign and copies the link for the players', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { account: nerea, firstAccount: false },
    'GET /campaigns': [],
    'POST /campaigns': { id: campaign.id },
    [`GET /campaigns/${campaign.id}`]: campaign,
    [`POST /campaigns/${campaign.id}/invitation`]: invitation,
  };
  await pretendAll(page, answers);
  // As in a tablet that enters over plain HTTP, where the browser does not offer the clipboard.
  await page.addInitScript(() =>
    Object.defineProperty(window, 'isSecureContext', { value: false }),
  );
  await page.goto('/');

  await page.getByRole('button', { name: 'Crear una campaña' }).click();
  await page.getByLabel('Nombre').fill('La sombra del faro');
  await page.getByRole('button', { name: 'Crear la campaña' }).click();
  await expect(page).toHaveURL(here);
  await page.getByRole('link', { name: 'Jugadores' }).click();
  await expect(page.getByRole('button', { name: 'Crear el enlace' })).toBeVisible();

  answers[`GET /campaigns/${campaign.id}`] = { ...campaign, invitation };
  await page.getByRole('button', { name: 'Crear el enlace' }).click();
  await page.getByRole('button', { name: 'Copiar' }).click();
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible();

  await page.getByRole('button', { name: 'Cambiar el nombre o de qué va' }).click();
  await page.getByLabel('Nombre').fill('');
  await page.keyboard.press('ControlOrMeta+V');
  await expect(page.getByLabel('Nombre')).toHaveValue(invitation.link);
});

test('somebody new opens the link and ends up in the campaign', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { firstAccount: false },
    'POST /invitations/preview': { campaign: campaign.name, dm: 'Nerea' },
    'POST /sign-ups': {},
    'POST /email-links/check': { purpose: 'CREATE_ACCOUNT', email: lucia.email },
    'POST /accounts': lucia,
    'POST /invitations/acceptance': { campaign: campaign.id },
    [`GET /campaigns/${campaign.id}`]: { ...campaign, role: 'PLAYER' },
  };
  await pretendAll(page, answers, false);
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
  await expect(page.getByRole('heading', { name: campaign.name })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Secretos' })).toBeHidden();
});

test('what a DM changes is seen at once', async ({ page }) => {
  const withJon = { ...campaign, members: [...campaign.members, jon] };
  const read = `GET /campaigns/${campaign.id}`;
  const write = `PUT /campaigns/${campaign.id}`;
  const answers: Answers = {
    'GET /session': { account: nerea, firstAccount: false },
    [read]: withJon,
    [write]: new Refusal(409, 'CHANGED_MEANWHILE'),
    [`DELETE /campaigns/${campaign.id}/players/${jon.account}`]: null,
  };
  await pretendAll(page, answers);
  await page.goto(players);

  // The same campaign was open in another tab, and there it has another name now.
  await page.getByRole('button', { name: 'Cambiar el nombre o de qué va' }).click();
  await page.getByLabel('Nombre').fill('La luz del faro');
  answers[read] = { ...withJon, name: 'El faro', version: 1 };
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('ha cambiado desde que la abriste');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'El faro' })).toBeVisible();

  await page.getByRole('button', { name: 'Cambiar el nombre o de qué va' }).click();
  await page.getByLabel('Nombre').fill('La luz del faro');
  answers[read] = { ...withJon, name: 'La luz del faro', version: 2 };
  answers[write] = null;
  const sent = page.waitForRequest((request) => request.method() === 'PUT');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  expect((await sent).postDataJSON()).toMatchObject({ name: 'La luz del faro', version: 1 });
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('link', { name: 'La luz del faro' })).toBeVisible();

  await page.getByRole('button', { name: 'Quitar a Jon' }).click();
  answers[read] = campaign;
  await page.getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Quitar a Jon' })).toBeHidden();
});

test('a campaign is only deleted after writing its name', async ({ page }) => {
  const answers: Answers = {
    'GET /session': { account: nerea, firstAccount: false },
    'GET /campaigns': [],
    [`GET /campaigns/${campaign.id}`]: campaign,
  };
  await pretendAll(page, answers);
  await page.goto(players);

  await page.getByRole('button', { name: 'Borrar la campaña…' }).click();
  await page.getByLabel('Escribe «La sombra del faro»').fill('La sombra');
  await page.getByRole('button', { name: 'Borrar la campaña', exact: true }).click();
  await expect(page.getByText('No coincide con el nombre de la campaña.')).toBeVisible();

  answers[`DELETE /campaigns/${campaign.id}`] = null;
  await page.getByLabel('Escribe «La sombra del faro»').fill('La sombra del faro');
  await page.getByRole('button', { name: 'Borrar la campaña', exact: true }).click();
  await expect(page).toHaveURL('/campanas');
});
