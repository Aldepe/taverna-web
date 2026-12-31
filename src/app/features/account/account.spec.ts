import { open, PretendServer, refuses } from '../../../testing/pretend-server';
import { browserName } from '../../shared/browser-name';

const nerea = { id: '1', email: 'nerea@example.com', name: 'Nerea' };
const session = { signedInAt: '2026-12-26T18:00:00Z', lastUsedAt: '2026-12-27T18:00:00Z' };

describe('the account', () => {
  let server: PretendServer;

  beforeEach(() => {
    server = new PretendServer()
      .on('GET /api/v1/session', { account: nerea, firstAccount: false })
      .on('GET /api/v1/account/sessions', [
        { ...session, id: 'a', current: true, browser: 'Windows Chrome' },
        { ...session, id: 'b', current: false, browser: 'iPad Safari' },
      ]);
  });

  it('changes the name everywhere at once', async () => {
    server.on('PUT /api/v1/account/name', { ...nerea, name: 'Nerea la Roja' });
    const web = await open(server, '/cuenta');
    web.write('Cómo te llaman en la mesa', 'Nerea la Roja');

    await web.press('Guardar el nombre');

    expect(web.page.querySelector('h1')?.textContent).toBe('Nerea la Roja');
    expect(web.page.querySelector('header')?.textContent).toContain('Nerea la Roja');
  });

  it('says next to the field that the current password is wrong', async () => {
    server.on('PUT /api/v1/account/password', refuses(403, 'WRONG_PASSWORD'));
    const web = await open(server, '/cuenta');
    web.write('La de ahora', 'no me acuerdo');
    web.write('La nueva', 'tres tristes trasgos');

    await web.press('Cambiar la contraseña');

    expect(web.text()).toContain('La contraseña actual no es correcta.');
  });

  it('shows at once that a new password has closed the other sessions', async () => {
    server.on('PUT /api/v1/account/password', () => {
      server.on('GET /api/v1/account/sessions', [{ ...session, id: 'a', current: true }]);
    });
    const web = await open(server, '/cuenta');
    expect(web.text()).toContain('Safari en un iPad');
    web.write('La de ahora', 'la de siempre');
    web.write('La nueva', 'tres tristes trasgos');

    await web.press('Cambiar la contraseña');

    expect(web.text()).toContain('Cambiada.');
    expect(web.text()).not.toContain('Safari en un iPad');
  });

  it('closes the session of another device', async () => {
    server.on('DELETE /api/v1/account/sessions/b', () => {
      server.on('GET /api/v1/account/sessions', [{ ...session, id: 'a', current: true }]);
    });
    const web = await open(server, '/cuenta');
    expect(web.text()).toContain('Safari en un iPad');

    await web.press('Cerrar');

    expect(web.text()).not.toContain('Safari en un iPad');
    expect(web.has('Cerrar todas menos esta')).toBe(false);
  });

  it('leaves nothing behind when the person goes', async () => {
    server.on('DELETE /api/v1/session', () => {
      server.on('GET /api/v1/session', { firstAccount: false });
    });
    const web = await open(server, '/cuenta');

    await web.press('Cerrar sesión');

    expect(web.address()).toBe('/entrar');
    expect(web.text()).not.toContain('Nerea');
  });
});

describe('the name of a browser', () => {
  const names = {
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0':
      'Edge en Windows',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Safari/537.36':
      'Samsung Internet en Android',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1':
      'Chrome en un iPhone',
    'Mozilla/5.0 (X11; Linux x86_64; rv:143.0) Gecko/20100101 Firefox/143.0': 'Firefox en Linux',
    'curl/8.4': 'Un navegador',
  };

  for (const [text, name] of Object.entries(names)) {
    it(`is ${name}`, () => expect(browserName(text)).toBe(name));
  }
});
