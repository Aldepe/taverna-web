import { TestBed } from '@angular/core/testing';
import { open, PretendServer, refuses } from '../../../testing/pretend-server';
import { PretendStory } from '../../../testing/pretend-story';
import { Session } from '../session/session';

const nerea = { id: 'nerea', email: 'nerea@example.com', name: 'Nerea', keeper: false };
const session = { account: nerea, firstAccount: false, sendsMail: false, version: '1.0.0' };
const here = '/api/v1/campaigns/7';

async function atHome() {
  const server = new PretendServer()
    .on('GET /api/v1/session', session)
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', members: [], role: 'DM' })
    .tells('7', new PretendStory('nerea', true));
  const web = await open(server, '/campanas/7');
  await vi.waitFor(() => expect(web.text()).toContain('La sombra del faro'));
  return { ...web, server, live: server.live };
}

const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

describe('when Taverna closes', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
      shouldAdvanceTime: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('says how much is left', async () => {
    const web = await atHome();
    web.live.says({ type: 'CLOSING', at: inSeconds(60), comesBack: false });
    await web.settle();
    expect(web.text()).toMatch(/Taverna se apaga en 60 s/);

    await vi.advanceTimersByTimeAsync(20_000);
    await web.settle();

    expect(web.text()).toMatch(/Taverna se apaga en (39|40) s/);
    expect(web.text()).toContain('Todo lo que hay está guardado.');
  });

  it('does not say that it is the connection', async () => {
    const web = await atHome();
    web.live.says({ type: 'CLOSING', at: inSeconds(1), comesBack: true });
    await web.settle();
    web.server.on('GET /api/v1/session', refuses(0));
    web.live.up = false;
    web.live.cut();
    await vi.advanceTimersByTimeAsync(5_500);
    await web.settle();

    expect(web.text()).toContain('Taverna se está actualizando');
  });

  it('waits for it when it has closed by itself, and goes on as it was', async () => {
    const web = await atHome();
    web.server.on('GET /api/v1/session', refuses(0));
    web.live.up = false;
    web.live.cut();
    await web.settle();
    expect(web.text()).not.toContain('Se ha apagado el fuego');
    await vi.advanceTimersByTimeAsync(5_500);
    await web.settle();
    expect(web.text()).toContain('Se ha apagado el fuego');

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    await web.settle();
    expect(web.text()).toContain('Sigue sin responder');

    web.server.on('GET /api/v1/session', session);
    web.live.up = true;
    await vi.advanceTimersByTimeAsync(7_000);
    await web.settle();
    expect(web.text()).not.toContain('Sigue sin responder');
    expect(web.address()).toBe('/campanas/7');
  });

  it('only says that the connection is cut when the server still answers', async () => {
    const web = await atHome();
    web.live.up = false;
    web.live.cut();
    await vi.advanceTimersByTimeAsync(5_500);
    await web.settle();

    expect(web.text()).toContain('Se ha cortado la conexión');
    expect(web.text()).not.toContain('Se ha apagado el fuego');
  });

  it('asks to load the page again when it comes back with another version', async () => {
    const web = await atHome();
    web.server.on('GET /api/v1/session', { ...session, version: '1.1.0' });
    // Somebody is writing, so nobody takes the page away from them.
    const field = document.createElement('textarea');
    document.body.append(field);
    field.focus();
    web.live.cut();
    await vi.advanceTimersByTimeAsync(1_000);
    await web.settle();
    field.remove();

    expect(TestBed.inject(Session).isOld()).toBe(true);
    expect(web.text()).toContain('Taverna se ha actualizado.');
    expect(web.has('Cargarla')).toBe(true);
  });
});

describe('how it goes in this device', () => {
  it('is told when it enters', async () => {
    const web = await atHome();

    await vi.waitFor(() => expect(web.live.reports).toHaveLength(1));
    expect(web.live.reports[0]).toEqual({ delay: expect.any(Number) as number });
  });
});
