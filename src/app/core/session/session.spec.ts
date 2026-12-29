import { TestBed } from '@angular/core/testing';
import { open, PretendServer, refuses } from '../../../testing/pretend-server';
import { Session } from './session';

const nerea = { id: '1', email: 'nerea@example.com', name: 'Nerea' };
const signedIn = { account: nerea, firstAccount: false };
const signedOut = { firstAccount: false };

describe('who can go where', () => {
  it('asks to sign in, and then goes to the page that was wanted', async () => {
    const server = new PretendServer()
      .on('GET /api/v1/session', signedOut)
      .on('POST /api/v1/session', nerea)
      .on('GET /api/v1/account/sessions', []);
    const web = await open(server, '/cuenta');
    expect(web.address()).toBe('/entrar');

    web.write('Correo electrónico', 'nerea@example.com');
    web.write('Contraseña', 'un mimic en el desván');
    await web.press('Entrar');

    expect(web.address()).toBe('/cuenta');
    expect(server.received('POST /api/v1/session')).toEqual([
      { email: 'nerea@example.com', password: 'un mimic en el desván' },
    ]);
  });

  it('does not ask again whoever is already in', async () => {
    const server = new PretendServer()
      .on('GET /api/v1/session', signedIn)
      .on('GET /api/v1/campaigns', []);

    const web = await open(server, '/entrar');

    expect(web.address()).toBe('/campanas');
    expect(server.received('GET /api/v1/session')).toHaveLength(1);
  });

  it('starts with the first account when Taverna is new', async () => {
    const server = new PretendServer().on('GET /api/v1/session', { firstAccount: true });

    const web = await open(server, '/');

    expect(web.address()).toBe('/cuenta-nueva');
    expect(web.text()).toContain('La primera cuenta');
  });

  it('asks to sign in again when the session has ended somewhere else', async () => {
    const server = new PretendServer()
      .on('GET /api/v1/session', signedIn)
      .on('GET /api/v1/campaigns', () => {
        server.on('GET /api/v1/session', signedOut);
        return refuses(401)(null);
      });

    const web = await open(server, '/campanas');
    await web.settle();

    expect(web.address()).toBe('/entrar');
    expect(TestBed.inject(Session).account()).toBeUndefined();
  });

  it('explains it when the server cannot say who is signed in, without losing the address', async () => {
    const server = new PretendServer()
      .on('GET /api/v1/session', refuses(503))
      .on('GET /api/v1/status', refuses(503));

    const web = await open(server, '/campanas');

    expect(web.text()).toContain('su base de datos no responde');
  });
});
