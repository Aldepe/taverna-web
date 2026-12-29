import { open, PretendServer, refuses } from '../../../testing/pretend-server';

const working = {
  version: '0.2.0',
  starts: 7,
  firstStartedAt: '2026-12-28T18:00:00Z',
  startedAt: '2026-12-29T18:00:00Z',
};

describe('the status of the server', () => {
  it('shows the version and the number of starts', async () => {
    const web = await open(new PretendServer().on('GET /api/v1/status', working), '/estado');

    expect(web.text()).toContain('Todo funciona.');
    expect(web.text()).toContain('0.2.0');
    expect(web.text()).toContain('7');
  });

  it('says that the server is not ready', async () => {
    const web = await open(new PretendServer().on('GET /api/v1/status', refuses(503)), '/estado');

    expect(web.text()).toContain('su base de datos no responde');
  });

  it('checks again when nobody answered', async () => {
    const server = new PretendServer().on('GET /api/v1/status', refuses(0));
    const web = await open(server, '/estado');
    expect(web.text()).toContain('Taverna no responde.');

    server.on('GET /api/v1/status', working);
    await web.press('Comprobar otra vez');

    expect(web.text()).toContain('Todo funciona.');
  });
});
