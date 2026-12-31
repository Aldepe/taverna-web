import { open, PretendServer, refuses } from '../../../testing/pretend-server';
import { PretendStory } from '../../../testing/pretend-story';
import { COURIER } from './moving';

const nerea = { id: '1', email: 'nerea@example.com', name: 'Nerea' };
const campaign = {
  ...{ id: '7', name: 'La sombra del faro', description: '', version: 3, role: 'DM' },
  members: [{ account: '1', name: 'Nerea', role: 'DM', joinedAt: '2026-12-01T18:00:00Z' }],
};
const contents = { pages: 51, maps: 4, images: 12, characters: 3, ties: 21, notes: 1 };
const ready = {
  ...{ id: 'f1', name: 'La sombra del faro 2026-12-31.taverna', bytes: 224_395_264 },
  contents,
};
const arrived = {
  ...{ id: 'f2', name: 'La sombra del faro', savedAt: '2026-12-31T20:20:00Z', ours: true },
  contents,
  people: [
    { name: 'Nerea', dm: true, comesBack: false },
    { name: 'Jon', dm: false, comesBack: true },
    { name: 'Marta', dm: false, comesBack: false },
  ],
};
const SAVE = 'POST /api/v1/campaigns/7/files';
const SEND = 'POST /api/v1/campaign-files';

const signedIn = () => {
  const server = new PretendServer()
    .on('GET /api/v1/session', { account: nerea, firstAccount: false })
    .on('GET /api/v1/campaigns', [])
    .on('GET /api/v1/trash', [])
    .on('GET /api/v1/campaigns/7', campaign)
    .tells('7', new PretendStory('1', true));
  server.providers.push({ provide: COURIER, useValue: server });
  return server;
};

/** Whoever prefers it without movement does not wait for the book either. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a campaign that is saved in a file', () => {
  const downloads: string[] = [];

  beforeEach(() => {
    downloads.length = 0;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(`${this.getAttribute('href')} ${this.download}`);
    });
  });

  it('is downloaded, and says that the secrets go in it', async () => {
    const web = await open(signedIn().on(SAVE, ready), '/campanas/7/jugadores');

    await web.press('Guardar una copia');
    await vi.waitFor(() => expect(web.text()).toContain('Está guardada'));

    expect(downloads).toEqual(['/api/v1/campaign-files/f1 La sombra del faro 2026-12-31.taverna']);
    expect(web.text()).toContain('214 MB, en tus descargas.');
    expect(web.text()).toContain('Dentro van también tus secretos');
    await web.press('Descargarla otra vez');
    expect(downloads).toHaveLength(2);
  });

  it('can be tried again when it is not possible', async () => {
    const server = signedIn().on(SAVE, refuses(503, 'NO_ROOM'));
    const web = await open(server, '/campanas/7/jugadores');
    await web.press('Guardar una copia');
    await vi.waitFor(() => expect(web.text()).toContain('No se ha podido guardar'));
    expect(web.text()).toContain('No queda sitio en el disco');

    server.on(SAVE, ready);
    await web.press('Volver a intentarlo');

    await vi.waitFor(() => expect(web.text()).toContain('Está guardada'));
  });
});

describe('a campaign that comes in a file', () => {
  const file = new File(['PK'], 'La sombra del faro 2026-12-31 (1).taverna');

  /** As if somebody had chosen it in the window of the system. */
  async function choose(server: PretendServer) {
    const web = await open(server, '/campanas');
    await web.press('Traer una de un archivo');
    const field = web.page.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(field, 'files', { value: [file] });
    field.dispatchEvent(new Event('change'));
    await web.settle();
    return web;
  }

  it('says what is in it and who comes back, before bringing it', async () => {
    const server = signedIn().on(SEND, arrived).on('POST /api/v1/campaign-files/f2/campaign', {
      id: '7',
    });
    const web = await choose(server);
    await vi.waitFor(() => expect(web.has('Traerla')).toBe(true));

    expect(server.received(SEND)).toEqual([file]);
    expect(web.text()).toMatch(/La guardó Nerea el 31 de diciembre de 2026 a las \d+:20\./);
    expect(web.text()).toMatch(/51 ?páginas/);
    expect(web.text()).toMatch(/Jon Tiene cuenta aquí\. Vuelve con su personaje/);
    expect(web.text()).toMatch(/Marta No tiene cuenta aquí/);
    expect(web.text()).not.toContain('Ahora la dirigirás tú');

    await web.press('Traerla');
    expect(web.address()).toBe('/campanas/7');
  });

  it('says that nobody comes back when another Taverna saved it', async () => {
    const web = await choose(
      signedIn().on(SEND, {
        ...arrived,
        ours: false,
        people: [{ name: 'Iker', dm: true, comesBack: false }],
      }),
    );
    await vi.waitFor(() => expect(web.has('Traerla')).toBe(true));

    expect(web.text()).toContain('La guardó Iker');
    expect(web.text()).toContain('Ahora la dirigirás tú');
    expect(web.text()).toContain('tendrás que invitar a los jugadores otra vez');
  });

  it('can be another one when that was not a campaign', async () => {
    const web = await choose(signedIn().on(SEND, refuses(422, 'FILE_NOT_VALID')));
    await vi.waitFor(() => expect(web.text()).toContain('no es una campaña guardada con Taverna'));

    expect(web.text()).toContain('Suelta aquí el libro');
  });
});

describe('what has been deleted', () => {
  const at = '2026-12-28T20:00:00Z';
  const until = new Date(Date.now() + 11.5 * 24 * 3_600_000).toISOString();
  const page = { id: 'p1', kind: 'PAGE', name: 'La puerta', by: 'Nerea', deletedAt: at, until };
  const TRASH = 'GET /api/v1/campaigns/7/trash';

  it('comes back to where it was', async () => {
    const server = signedIn()
      .on(TRASH, [page])
      .on('POST /api/v1/trash/p1/return', () => {
        server.on(TRASH, []);
        return null;
      });
    const web = await open(server, '/campanas/7/papelera');
    expect(web.text()).toMatch(/La puerta Página\. Lo borró Nerea el 28 de diciembre/);
    expect(web.text()).toContain('Se irá en 12 días');

    await web.press('Devolver La puerta');
    await web.settle();

    expect(web.text()).toContain('Está vacía.');
  });

  it('goes away for good only after asking', async () => {
    const server = signedIn()
      .on(TRASH, [page])
      .on('DELETE /api/v1/trash/p1', () => {
        server.on(TRASH, []);
        return null;
      });
    const web = await open(server, '/campanas/7/papelera');
    await web.press('Borrar ya La puerta');
    expect(web.text()).toContain('La puerta no se podrá recuperar');

    await web.press('Borrar para siempre');
    await web.settle();

    expect(web.text()).toContain('Está vacía.');
  });

  it('says that where it was has to come back first', async () => {
    const web = await open(
      signedIn()
        .on(TRASH, [page])
        .on('POST /api/v1/trash/p1/return', refuses(409, 'NOWHERE_TO_GO_BACK')),
      '/campanas/7/papelera',
    );

    await web.press('Devolver La puerta');

    expect(web.text()).toContain('Devuelve eso primero.');
    expect(web.has('Devolver La puerta')).toBe(true);
  });

  it('can be a whole campaign, which is with the others', async () => {
    const gone = { ...page, id: '9', kind: 'CAMPAIGN', name: 'Mil y una deudas', by: 'Nerea' };
    const server = signedIn()
      .on('GET /api/v1/trash', [gone])
      .on('POST /api/v1/trash/9/return', () => {
        const summary = { description: '', dm: 'Nerea', players: 0, role: 'DM' };
        server.on('GET /api/v1/campaigns', [{ ...summary, id: '9', name: 'Mil y una deudas' }]);
        server.on('GET /api/v1/trash', []);
        return null;
      });
    const web = await open(server, '/campanas');
    expect(web.text()).toContain('Borradas');

    await web.press('Devolver Mil y una deudas');
    await web.settle();

    expect(web.text()).not.toContain('Borradas');
    expect(web.text()).toContain('Mil y una deudas Eres DM');
  });
});
