import { open, PretendServer, refuses } from '../../../testing/pretend-server';

const lucia = { id: '2', email: 'lucia@example.com', name: 'Lucía' };

describe('signing in', () => {
  const server = () => new PretendServer().on('GET /api/v1/session', { firstAccount: false });

  it('says it when the password is wrong, and lets try again', async () => {
    const web = await open(
      server().on('POST /api/v1/session', refuses(401, 'WRONG_CREDENTIALS')),
      '/entrar',
    );
    web.write('Correo electrónico', 'lucia@example.com');
    web.write('Contraseña', 'no me acuerdo');

    await web.press('Entrar');

    expect(web.address()).toBe('/entrar');
    expect(web.text()).toContain('El correo o la contraseña no son correctos.');
  });

  it('does not ask the server for nothing', async () => {
    const pretend = server();
    const web = await open(pretend, '/entrar');

    await web.press('Entrar');

    expect(web.text()).toContain('Escribe tu correo.');
    expect(web.page.querySelector('input')).toBe(document.activeElement);
    expect(pretend.received('POST /api/v1/session')).toEqual([]);
  });
});

describe('a new account', () => {
  const server = () =>
    new PretendServer()
      .on('GET /api/v1/session', { firstAccount: false })
      .on('POST /api/v1/email-links/check', { purpose: 'CREATE_ACCOUNT', email: lucia.email });

  it('is created with the link of the message, and accepts the invitation that came with it', async () => {
    const pretend = server()
      .on('POST /api/v1/accounts', lucia)
      .on('POST /api/v1/invitations/preview', { campaign: 'La sombra del faro', dm: 'Nerea' })
      .on('POST /api/v1/invitations/acceptance', { campaign: '7' })
      .on('GET /api/v1/campaigns/7', refuses(404, 'CAMPAIGN_NOT_FOUND'));
    const web = await open(pretend, '/cuenta-nueva#secreto.invitacion');
    web.write('Tu nombre', 'Lucía');
    web.write('Contraseña', 'tres tristes trasgos');

    await web.press('Crear la cuenta');

    expect(pretend.received('POST /api/v1/accounts')).toEqual([
      {
        secret: 'secreto',
        invitation: 'invitacion',
        name: 'Lucía',
        password: 'tres tristes trasgos',
      },
    ]);
    expect(pretend.received('POST /api/v1/invitations/acceptance')).toEqual([
      { invitation: 'invitacion' },
    ]);
    expect(web.address()).toBe('/campanas/7');
  });

  it('shows next to the password what is wrong with it', async () => {
    const web = await open(
      server().on('POST /api/v1/accounts', refuses(422, 'PASSWORD_TOO_EASY')),
      '/cuenta-nueva#secreto',
    );
    web.write('Tu nombre', 'Lucía');
    web.write('Contraseña', 'contraseña123');

    await web.press('Crear la cuenta');

    const password = web.page.querySelector('input[autocomplete=new-password]')!;
    const described = password.getAttribute('aria-describedby')!.split(' ');
    expect(password.getAttribute('aria-invalid')).toBe('true');
    expect(described.map((id) => document.getElementById(id)?.textContent).join(' ')).toContain(
      'Es demasiado fácil de adivinar.',
    );
  });

  it('is not possible with a link that was used before', async () => {
    const web = await open(
      server().on('POST /api/v1/email-links/check', refuses(410, 'LINK_NOT_VALID')),
      '/cuenta-nueva#secreto',
    );

    expect(web.text()).toContain('Este enlace ya no sirve.');
    expect(web.has('Crear la cuenta')).toBe(false);
  });

  it('needs an invitation, except the first one', async () => {
    const web = await open(server(), '/cuenta-nueva');

    expect(web.text()).toContain('Hace falta una invitación');
    expect(web.has('Enviarme el enlace')).toBe(false);
  });
});

describe('a lost password', () => {
  it('does not say whether the address has an account', async () => {
    const pretend = new PretendServer()
      .on('GET /api/v1/session', { firstAccount: false })
      .on('POST /api/v1/password-resets', null);
    const web = await open(pretend, '/contrasena');
    web.write('Correo electrónico', 'lucia@example.com');

    await web.press('Enviarme el enlace');

    expect(web.text()).toContain('Si hay una cuenta con el correo lucia@example.com');
    expect(pretend.received('POST /api/v1/password-resets')).toEqual([
      { email: 'lucia@example.com' },
    ]);
  });

  it('is changed with the link, and then one signs in as always', async () => {
    const pretend = new PretendServer()
      .on('GET /api/v1/session', { firstAccount: false })
      .on('POST /api/v1/email-links/check', { purpose: 'RESET_PASSWORD', email: lucia.email })
      .on('POST /api/v1/password-resets/completion', null);
    const web = await open(pretend, '/contrasena#secreto');
    web.write('Contraseña nueva', 'tres tristes trasgos');

    await web.press('Cambiar la contraseña');

    expect(web.address()).toBe('/entrar');
    expect(web.text()).toContain('La contraseña ya está cambiada.');
  });
});
