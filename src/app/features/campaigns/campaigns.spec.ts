import { open, PretendServer, refuses } from '../../../testing/pretend-server';
import { PretendStory } from '../../../testing/pretend-story';

const nerea = { id: '1', email: 'nerea@example.com', name: 'Nerea' };
const campaign = {
  id: '7',
  name: 'La sombra del faro',
  description: 'Tres noches.',
  version: 3,
  role: 'DM',
  members: [
    { account: '1', name: 'Nerea', role: 'DM', joinedAt: '2026-12-01T18:00:00Z', me: true },
    { account: '2', name: 'Jon', role: 'PLAYER', joinedAt: '2026-12-02T18:00:00Z', me: false },
  ],
};
const invitation = {
  link: 'http://192.168.1.20:8100/unirse#secreto',
  expiresAt: '2099-01-01T12:00:00Z',
  maxUses: 5,
  uses: 1,
  works: true,
};

const signedIn = () =>
  new PretendServer()
    .on('GET /api/v1/session', { account: nerea, firstAccount: false })
    .tells('7', new PretendStory('1', true));

describe('my campaigns', () => {
  it('say in which ones I am the DM', async () => {
    const summary = { description: '', dm: 'Iker', players: 3 };
    const web = await open(
      signedIn().on('GET /api/v1/campaigns', [
        { ...summary, id: '7', name: 'La sombra del faro', role: 'DM', players: 1 },
        { ...summary, id: '8', name: 'Mil y una deudas', role: 'PLAYER' },
      ]),
      '/',
    );

    expect(web.text()).toContain('La sombra del faro Eres DM · 1 jugador');
    expect(web.text()).toContain('Mil y una deudas Juegas · DM: Iker');
  });

  it('explain how to begin when there are none', async () => {
    const web = await open(signedIn().on('GET /api/v1/campaigns', []), '/campanas');

    expect(web.text()).toContain('Todavía no estás en ninguna campaña.');
    expect(web.has('Crear una campaña')).toBe(true);
  });

  it('can be asked for again when something fails', async () => {
    const server = signedIn().on('GET /api/v1/campaigns', refuses(503));
    const web = await open(server, '/campanas');
    expect(web.text()).toContain('La base de datos no responde.');

    server.on('GET /api/v1/campaigns', []);
    await web.press('Volver a intentarlo');

    expect(web.text()).toContain('Todavía no estás en ninguna campaña.');
  });
});

describe('the players of a campaign', () => {
  it('lets its DM do everything', async () => {
    const web = await open(
      signedIn().on('GET /api/v1/campaigns/7', { ...campaign, invitation }),
      '/campanas/7/jugadores',
    );

    expect(document.title).toBe('Jugadores · Taverna');
    expect(web.has('Cambiar el nombre o de qué va')).toBe(true);
    expect(web.has('Quitar a Jon')).toBe(true);
    expect(web.page.querySelector<HTMLInputElement>('[readonly]')?.value).toBe(invitation.link);
  });

  it('only lets a player leave', async () => {
    const web = await open(
      signedIn().on('GET /api/v1/campaigns/7', { ...campaign, role: 'PLAYER' }),
      '/campanas/7/jugadores',
    );

    expect(web.has('Dejar la campaña…')).toBe(true);
    expect(web.has('Cambiar el nombre o de qué va')).toBe(false);
    expect(web.has('Quitar a Jon')).toBe(false);
    expect(web.text()).not.toContain('Invitación');
  });

  it('gets an invitation, for as many people and days as the DM says', async () => {
    const server = signedIn()
      .on('GET /api/v1/campaigns/7', campaign)
      .on('POST /api/v1/campaigns/7/invitation', () => {
        server.on('GET /api/v1/campaigns/7', { ...campaign, invitation });
        return invitation;
      });
    const web = await open(server, '/campanas/7/jugadores');

    await web.press('Crear el enlace');

    expect(server.received('POST /api/v1/campaigns/7/invitation')).toEqual([
      { people: 5, days: 7 },
    ]);
    expect(web.text()).toContain('Caduca el jueves 1 de enero');
    expect(web.text()).toContain('Usada 1 de 5 veces.');
  });

  it.each([
    ['http://localhost:8100', 'Este enlace solo se abre en este PC.'],
    ['http://192.168.1.20:8100', 'Este enlace solo se abre en la red de tu casa.'],
    ['https://taverna.example.ts.net', ''],
  ])('says how far %s gets', async (address, warning) => {
    const link = `${address}/unirse#secreto`;
    const web = await open(
      signedIn().on('GET /api/v1/campaigns/7', {
        ...campaign,
        invitation: { ...invitation, link },
      }),
      '/campanas/7/jugadores',
    );

    expect(web.text().includes('Para jugar por internet')).toBe(!!warning);
    expect(web.text()).toContain(warning);
  });
});

describe('an invitation', () => {
  const offer = { campaign: 'La sombra del faro', dm: 'Nerea' };

  it('is accepted by whoever is signed in', async () => {
    const server = signedIn()
      .on('POST /api/v1/invitations/preview', offer)
      .on('POST /api/v1/invitations/acceptance', { campaign: '7' })
      .on('GET /api/v1/campaigns/7', { ...campaign, role: 'PLAYER' });
    const web = await open(server, '/unirse#secreto');
    expect(web.text()).toContain('Nerea te invita a jugar en esta campaña.');

    await web.press('Unirme como Nerea');

    expect(web.address()).toBe('/campanas/7');
  });

  it('takes whoever is already in straight to the campaign', async () => {
    const server = signedIn()
      .on('POST /api/v1/invitations/preview', { ...offer, alreadyIn: '7' })
      .on('POST /api/v1/invitations/acceptance', { campaign: '7' })
      .on('GET /api/v1/campaigns/7', campaign);

    const web = await open(server, '/unirse#secreto');

    expect(web.address()).toBe('/campanas/7');
  });

  it('can be used by somebody else in the same device', async () => {
    const server = signedIn()
      .on('POST /api/v1/invitations/preview', offer)
      .on('DELETE /api/v1/session', () => {
        server.on('GET /api/v1/session', { firstAccount: false });
      });
    const web = await open(server, '/unirse#secreto');

    await web.press('No soy Nerea');

    expect(web.address()).toBe('/unirse#secreto');
    expect(web.text()).toContain('¿Es tu primera vez?');
  });

  it('sends the message to open an account', async () => {
    const server = new PretendServer()
      .on('GET /api/v1/session', { firstAccount: false })
      .on('POST /api/v1/invitations/preview', offer)
      .on('POST /api/v1/sign-ups', null);
    const web = await open(server, '/unirse#secreto');
    web.write('Correo electrónico', 'lucia@example.com');

    await web.press('Enviarme el enlace');

    expect(server.received('POST /api/v1/sign-ups')).toEqual([
      { email: 'lucia@example.com', invitation: 'secreto' },
    ]);
    expect(web.text()).toContain('Hemos escrito a lucia@example.com');
  });

  it('that does not work says so', async () => {
    const web = await open(
      new PretendServer()
        .on('GET /api/v1/session', { firstAccount: false })
        .on('POST /api/v1/invitations/preview', refuses(410, 'INVITATION_NOT_VALID')),
      '/unirse#secreto',
    );

    expect(web.text()).toContain('Esta invitación ya no sirve');
  });
});
