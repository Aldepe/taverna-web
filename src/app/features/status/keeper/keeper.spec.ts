import { open, PretendServer, refuses } from '../../../../testing/pretend-server';

const NEREA = { id: 'nerea', email: 'nerea@example.com', name: 'Nerea' };
const speed = { answers: 40, half: 18, most: 64, slow: 180 };
const GB = 1024 ** 3;

const details = {
  now: {
    ...{ speed, processor: 4, memory: 312 * 1024 ** 2, mostMemory: 512 * 1024 ** 2 },
    ...{ freeDisk: 183 * GB, wholeDisk: 476 * GB, database: 3.2, databaseSize: 18 * 1024 ** 2 },
  },
  lastDay: [{ at: new Date().toISOString(), speed, here: 2, messages: 90, failures: 0 }],
  people: [
    { account: 'jon', name: 'Jon', browser: 'Chrome/140 Windows', frames: 58, delay: 35 },
    { account: 'lucia', name: 'Lucía', browser: 'Android Chrome/140', frames: 14, delay: 60 },
  ],
  falls: [],
  outside: { at: '2026-12-31T20:00:00Z', milliseconds: 90 },
};

const copy = (daysAgo: number, more: object = {}) => ({
  id: `copy-${daysAgo}`,
  madeAt: new Date(Date.now() - daysAgo * 24 * 3_600_000).toISOString(),
  ...{
    reason: 'EVENING',
    tried: true,
    bytes: 214 * 1024 ** 2,
    campaigns: [],
    here: true,
    away: true,
  },
  ...more,
});
const shelf = {
  ...{ possible: true, busy: false, otherPlace: 'C:\\Users\\nerea\\OneDrive\\Taverna' },
  copies: [copy(0), copy(1, { away: false }), copy(3)],
};

const failure = {
  ...{ code: 'K7F2', side: 'SERVER', doing: 'POST /api/v1/campaigns/{campaign}/token-images' },
  ...{
    message: 'java.io.IOException: No space left',
    trace: 'at DiskImageFiles.write',
    browser: '',
  },
  ...{ who: 'Jon', firstAt: '2026-12-31T19:00:00Z', lastAt: '2026-12-31T20:14:00Z', times: 3 },
  seen: false,
};

function taverna(more: Record<string, unknown> = {}, keeper = true): PretendServer {
  const server = new PretendServer();
  const answers = {
    'GET /api/v1/session': {
      ...{ account: { ...NEREA, keeper }, firstAccount: false, sendsMail: false },
      version: '1.0.0',
    },
    'GET /api/v1/status': {
      ...{ version: '1.0.0', starts: 7 },
      ...{ firstStartedAt: '2026-12-28T18:00:00Z', startedAt: '2026-12-29T18:00:00Z' },
    },
    'GET /api/v1/status/details': details,
    'GET /api/v1/status/troubles': [],
    'GET /api/v1/copies': shelf,
    'GET /api/v1/failures': [],
    'GET /api/v1/logbook': { lines: [], more: false },
    ...more,
  };
  for (const [what, answer] of Object.entries(answers)) {
    server.on(what, answer);
  }
  return server;
}

describe('how Taverna is going', () => {
  it('is all on one page for whoever has it in their PC', async () => {
    const web = await open(taverna(), '/estado');

    expect(web.text()).toContain('Cómo va Taverna');
    expect(web.text()).toContain('Todo va bien');
    expect(web.text()).toMatch(/tarda en contestar ?18 ms/);
    expect(web.text()).toMatch(/desde Internet ?90 ms/);
    expect(web.text()).toMatch(/libres en el disco ?183 GB/);
    expect(web.text()).toContain('Jon');
    expect(web.text()).toContain('Nada en el último mes.');
  });

  it('is only what everybody can know for the others, and nothing else is asked for', async () => {
    const server = taverna({}, false);
    const web = await open(server, '/estado');

    expect(web.text()).toContain('Todo funciona.');
    expect(web.text()).not.toContain('Las copias');
    expect(server.requests.map(({ what }) => what)).toEqual([
      'GET /api/v1/session',
      'GET /api/v1/status',
    ]);
  });

  it('says who has it slow', async () => {
    const web = await open(taverna(), '/estado');
    const people = [...web.page.querySelectorAll('app-people-in li')];

    expect(people.map((person) => person.textContent.includes('Le va lento'))).toEqual([
      false,
      true,
    ]);
    expect(people[1].textContent).toContain('Chrome en Android');
  });

  it('has a seal for each day, which says whether there is a copy and where', async () => {
    const web = await open(taverna(), '/estado');
    const days = [...web.page.querySelectorAll('app-copies-shelf li')].map((day) => day.className);

    expect(days).toHaveLength(14);
    expect(days.slice(-5)).toEqual(['before', 'both', 'none', 'one', 'both today']);
    expect(web.text()).toContain('aquí y en OneDrive');
  });

  it('makes a copy and tells when it is done', async () => {
    // The ones that stop them too, or they would go on for ever.
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
      shouldAdvanceTime: true,
    });
    const server = taverna().on('POST /api/v1/copies', null);
    const web = await open(server, '/estado');

    server.on('GET /api/v1/copies', { ...shelf, busy: true });
    await web.press('Hacer una copia ahora');
    await vi.advanceTimersByTimeAsync(1_600);
    await web.settle();
    expect(web.text()).toContain('Haciendo una copia');

    server.on('GET /api/v1/copies', { ...shelf, copies: [copy(0), ...shelf.copies] });
    await vi.advanceTimersByTimeAsync(1_600);
    await web.settle();
    expect(web.text()).not.toContain('Haciendo una copia');
    vi.useRealTimers();
  });

  it('explains why there is no copy', async () => {
    const setback = {
      kind: 'NOT_AWAY',
      why: 'The disk D:\\ is not connected.',
      at: '2026-12-31T20:00:00Z',
    };
    const web = await open(
      taverna({
        'GET /api/v1/copies': { ...shelf, setback },
        'GET /api/v1/status/troubles': [{ kind: 'NO_COPY' }],
      }),
      '/estado',
    );

    expect(web.text()).toContain('Falta una copia');
    expect(web.text()).toContain('no se ha podido llevar a su otro sitio');
    expect(web.text()).toContain('The disk D:\\ is not connected.');
  });

  it('says what has failed, to whom and with which code, until it is seen', async () => {
    const server = taverna({
      'GET /api/v1/failures': [failure],
      'GET /api/v1/status/troubles': [{ kind: 'FAILURES' }],
      'PUT /api/v1/failures/seen': null,
    });
    const web = await open(server, '/estado');
    expect(web.text()).toContain('Algo ha fallado');
    expect(web.text()).toContain('Añadir algo a una imagen de ficha');
    expect(web.text()).toMatch(/A Jon\. Van 3 veces\. Código ?K7F2/);

    server.on('GET /api/v1/failures', [{ ...failure, seen: true }]);
    server.on('GET /api/v1/status/troubles', []);
    await web.press('Ya están vistos');

    expect(server.received('PUT /api/v1/failures/seen')).toHaveLength(1);
    expect(web.text()).toContain('Todo va bien');
    expect(web.has('Ya están vistos')).toBe(false);
  });

  it('tells when it closed by itself', async () => {
    const falls = [{ at: '2026-12-30T03:07:00Z', backAt: '2026-12-30T03:09:00Z' }];
    const web = await open(
      taverna({ 'GET /api/v1/status/details': { ...details, falls } }),
      '/estado',
    );

    expect(web.text()).toMatch(
      /Se cerró sola el 30 de diciembre a las \d+:07 y volvió a las \d+:09/,
    );
  });

  it('brings back only one campaign from the copy of another day', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
      shouldAdvanceTime: true,
    });
    const campaigns = [{ id: '7', name: 'La sombra del faro', dm: 'Nerea' }];
    const withOne = { ...shelf, copies: [copy(3, { campaigns })] };
    const server = taverna({ 'GET /api/v1/copies': withOne }).on(
      'POST /api/v1/copies/copy-3/campaigns/7',
      null,
    );
    const web = await open(server, '/estado');
    await web.press('La sombra del faro');
    expect(web.text()).toContain('como una campaña nueva de Nerea');

    server.on('GET /api/v1/copies', { ...withOne, busy: true });
    await web.press('Recuperarla');
    await vi.advanceTimersByTimeAsync(1_600);
    await web.settle();
    expect(web.text()).toContain('Sacando la campaña de la copia');

    const recovery = { name: 'La sombra del faro', dm: 'Nerea', campaign: '9', why: '', at: '' };
    server.on('GET /api/v1/copies', { ...withOne, recovery });
    await vi.advanceTimersByTimeAsync(1_600);
    await web.settle();
    expect(web.text()).toContain('«La sombra del faro» ha vuelto como una campaña nueva.');
    vi.useRealTimers();
  });

  it('says why a campaign could not come back', async () => {
    const recovery = {
      ...{ name: 'La sombra del faro', dm: 'Nerea', at: '2026-12-31T20:00:00Z' },
      why: 'The copy could not be read.',
    };
    const web = await open(taverna({ 'GET /api/v1/copies': { ...shelf, recovery } }), '/estado');

    expect(web.text()).toContain('«La sombra del faro» no ha podido volver.');
    expect(web.text()).toContain('The copy could not be read.');
  });

  it('has who comes in and what is deleted, day by day and in pieces', async () => {
    const line = (id: number, what: string, at: string, more: object = {}) => ({
      ...{ id, what, who: 'Jon', campaign: '', fromOutside: true, times: 1, at, lastAt: at },
      ...{ browser: 'Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile' },
      ...more,
    });
    const lines = [
      line(9, 'CAME_IN', '2026-12-31T20:02:00'),
      line(8, 'WRONG_PASSWORD', '2026-12-31T19:58:00', { times: 3 }),
      line(7, 'THROWN_AWAY', '2026-12-30T21:00:00', {
        ...{ who: 'Nerea', kind: 'PAGE', campaign: 'El faro', fromOutside: false },
      }),
    ];
    const server = taverna({ 'GET /api/v1/logbook': { lines, more: true } });
    const web = await open(server, '/estado');
    expect(web.text()).toMatch(/20:02 Jon ha entrado Chrome en Android, desde Internet/);
    expect(web.text()).toContain('Alguien ha fallado la contraseña de Jon 3 veces');
    expect(web.text()).toMatch(/Nerea ha borrado una página en «El faro» Chrome en Android, desde/);
    expect(web.page.querySelectorAll('app-log h3')).toHaveLength(2);

    server.on('GET /api/v1/logbook', {
      lines: [line(2, 'JOINED', '2026-12-01T10:00:00', { campaign: 'El faro' })],
      more: false,
    });
    await web.press('Ver lo anterior');

    expect(web.text()).toContain('Jon se ha unido a «El faro»');
    expect(web.text()).toContain('Jon ha entrado');
    expect(web.has('Ver lo anterior')).toBe(false);
  });

  it('shows the rest when one part fails', async () => {
    const web = await open(taverna({ 'GET /api/v1/copies': refuses(500) }), '/estado');

    expect(web.text()).toContain('Algo ha fallado en Taverna');
    expect(web.text()).toContain('Quién está');
  });
});

describe('the seal of the header', () => {
  const campaigns = { 'GET /api/v1/campaigns': [] };
  const sealOf = (page: HTMLElement) => page.querySelector('app-care-seal a');

  it('is only for whoever looks after Taverna', async () => {
    const web = await open(taverna(campaigns, false), '/campanas');

    expect(sealOf(web.page)).toBeNull();
  });

  it('says whether something needs them', async () => {
    const web = await open(
      taverna({ ...campaigns, 'GET /api/v1/status/troubles': [{ kind: 'LITTLE_DISK' }] }),
      '/campanas',
    );

    expect(sealOf(web.page)?.getAttribute('aria-label')).toBe('Taverna necesita que la mires');
  });
});
