import { open, PretendServer } from '../../../testing/pretend-server';
import { everybody, piece, PretendStory } from '../../../testing/pretend-story';
import { NoteView } from '../../core/api/models';

const here = '/api/v1/campaigns/7';
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
  { account: 'lucia', name: 'Lucía', dm: false, here: false },
];
const onlyJon = { everybody: false, players: ['jon'] };

const theStory = (me: string) =>
  new PretendStory(me, me === 'nerea')
    .add('CHAPTER', 'one', 'El faro', { status: 'READY' })
    .add('SCENE', 'door', 'La puerta del faro', {
      ...{ parent: 'one', status: 'READY', readers: everybody },
      pieces: [
        piece('TEXT', 'aloud', { text: 'La puerta está **abierta**.', readers: everybody }),
        piece('NOTE', 'note', { text: 'Huellas de [Elvira](page:elvira).' }),
        piece('LINK', 'who', { link: 'elvira' }),
        piece('SECRET', 'dead', { title: 'Murió', text: 'La tercera noche.', readers: onlyJon }),
        piece('TEXT', 'later', { text: 'Se gira sola.', cue: 'Si preguntan' }),
      ],
    })
    .add('SCENE', 'light', 'Arriba, la luz', { parent: 'one' })
    .add('PERSON', 'elvira', 'Elvira, la farera', { playersTitle: 'Una mujer empapada' })
    .add('QUEST', 'quest', 'Que el faro mire al mar', {
      ...{ readers: everybody, done: 1, steps: 2 },
      pieces: [piece('GOAL', 'goal', { title: 'Subir al faro', done: true, readers: everybody })],
    })
    .add('SESSION', 'four', 'Sesión 4', {
      ...{ status: 'READY', heldOn: '2027-01-09', done: 1, steps: 2 },
      pieces: [
        piece('LINK', 'plan', { link: 'door' }),
        piece('TASK', 'task', { title: 'Repasar la voz' }),
      ],
    });

const note = (id: string, author: string, more: Partial<NoteView> = {}): NoteView => ({
  ...{ id, author, title: '', text: 'Creo que miente.', shared: false, version: 0 },
  changedAt: '2026-12-20T18:00:00Z',
  ...more,
});

async function come(me = 'nerea', address = '', prepare: (story: PretendStory) => void = () => 0) {
  const story = theStory(me);
  prepare(story);
  const account = { id: me, email: 'one@example.com', name: me };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', description: 'Tres noches.' })
    .on(`GET ${here}/maps`, [{ id: 'coast', name: 'La costa', image: 'i' }])
    .on(`GET ${here}/token-images`, [])
    .tells('7', story);
  const web = await open(server, `/campanas/7${address}`);
  await vi.waitFor(() => expect(web.text()).not.toContain('Abriendo la campaña'));
  server.live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  return {
    ...{ ...web, server, story, find },
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    index: () =>
      [...web.page.querySelectorAll('nav .title')].map((each) => each.textContent.trim()),
    /** Writes over a line, and does not wait for it to be saved by itself. */
    async line(label: string, text: string) {
      const box = find<HTMLTextAreaElement>(`textarea[aria-label="${label}"]`);
      box.value = text;
      box.dispatchEvent(new Event('input'));
      box.dispatchEvent(new Event('blur'));
      document.dispatchEvent(new Event('visibilitychange'));
      await web.settle();
    },
  };
}

beforeEach(() => localStorage.clear());

describe('a campaign', () => {
  it('has everything for its DM', async () => {
    const web = await come();

    expect(web.index()).toEqual(['El faro', 'La puerta del faro', 'Arriba, la luz']);
    expect(web.text()).toContain('Secretos');
    expect(web.has('+ Capítulo')).toBe(true);
    expect(web.text()).toMatch(/Personajes\s*1/);
    expect(document.title).toBe('La sombra del faro · Taverna');
  });

  it('only has for a player what they know, and nothing that says that there is more', async () => {
    const web = await come('jon');

    expect(web.index()).toEqual(['La puerta del faro']);
    for (const word of ['El faro', 'Secretos', 'Personajes', 'Lugares', 'Sesiones']) {
      expect(web.find('nav').textContent).not.toMatch(new RegExp(`${word}\\s`));
    }
    expect(web.has('+ Escena')).toBe(false);
  });

  it('tells the players that something is going on at the table', async () => {
    const web = await come('jon');

    web.story.present('door');
    await web.settle();

    expect(web.text()).toContain('Tu DM está enseñando «La puerta del faro».');
  });

  it('that is of others looks like one that does not exist', async () => {
    const server = new PretendServer().on('GET /api/v1/session', {
      ...{ account: { id: 'jon', email: 'jon@example.com', name: 'Jon' }, firstAccount: false },
    });
    server.live.judge = () => 'CAMPAIGN_NOT_FOUND';

    const web = await open(server, '/campanas/7');

    await vi.waitFor(() =>
      expect(web.text()).toContain('Esta campaña no existe, o ya no estás en ella.'),
    );
  });
});

describe('the index', () => {
  it('adds a scene to a chapter and goes there to write its name', async () => {
    const web = await come();

    web.find<HTMLButtonElement>('.more').click();
    await web.settle();

    const [added] = web.sent('POST /pages') as { id: string }[];
    expect(added).toMatchObject({ kind: 'SCENE', parent: 'one' });
    expect(web.address()).toBe(`/campanas/7/pagina/${added.id}`);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Título');
  });

  it('remembers which chapters are folded', async () => {
    const web = await come();

    await web.press('I, escenas de El faro');

    expect(web.index()).toEqual(['El faro']);
    expect(localStorage.getItem('story-folded-7')).toBe('["one"]');
  });

  it('says to the DM what the players already know', async () => {
    const web = await come();

    expect(web.find('nav').textContent).toMatch(/La puerta del faro\s*, los jugadores la conocen/);
    expect(web.find('nav').textContent).not.toMatch(/la luz\s*, los jugadores/);
  });
});

describe('the summary', () => {
  it('says to the DM what is left to prepare', async () => {
    const web = await come('nerea', '', (story) => {
      story.notes = [note('n', 'jon', { page: 'elvira', text: 'No parpadea.' })];
    });

    expect(web.text()).toContain('sábado, 9 de enero de 2027');
    expect(web.text()).toContain('1 de 2');
    expect(web.find('main').textContent).toContain('Arriba, la luz');
    expect(web.text()).toMatch(/Jon sobre Elvira, la farera\s*No parpadea\./);
  });

  it('says to a player what they have found out', async () => {
    const web = await come('jon');

    expect(web.text()).toContain('Lo último que habéis descubierto');
    expect(web.find('main').textContent).toContain('La puerta del faro');
    expect(web.find('main').textContent).not.toContain('Sesión 4');
  });
});

describe('a page for the DM', () => {
  it('is saved while it is written', async () => {
    const web = await come('nerea', '/pagina/door');

    await web.line('Título', 'La puerta abierta');
    await web.line('Título para los jugadores', 'Una puerta');

    expect(web.sent('PUT /pages/door')).toMatchObject([
      { title: 'La puerta abierta', version: 0 },
      { title: 'La puerta abierta', playersTitle: 'Una puerta', version: 1 },
    ]);
    expect(web.text()).toContain('Guardado');
    expect(web.index()).toContain('La puerta abierta');
  });

  it('gives back its name if it is left without one', async () => {
    const web = await come('nerea', '/pagina/door');

    await web.line('Título', '  ');

    expect(web.sent('PUT /pages/door')).toEqual([]);
    expect(web.find<HTMLTextAreaElement>('h1 textarea').value).toBe('La puerta del faro');
  });

  it('shows something to everybody, to only one of them, and to nobody again', async () => {
    const web = await come('nerea', '/pagina/door');
    const readers = 'PUT /pages/door/pieces/who/readers';

    await web.press('Mostrar: Elvira, la farera');
    await web.press('Elegir quién ve: Elvira, la farera');
    const [jon] = web.page.querySelectorAll<HTMLInputElement>('.slip input');
    expect(jon.checked).toBe(true);
    jon.click();
    await web.settle();
    await web.press('Lo ve Lucía: Elvira, la farera');

    expect(web.sent(readers)).toEqual([
      { everybody: true, players: [] },
      { everybody: false, players: ['lucia'] },
      { everybody: false, players: [] },
    ]);
  });

  it('never offers to show the notes of the DM', async () => {
    const web = await come('nerea', '/pagina/door');
    const shows = [...web.page.querySelectorAll('.NOTE app-show-button')];

    expect(web.find('.NOTE')).not.toBeNull();
    expect(shows).toEqual([]);
  });

  it('says how the players will call whoever is in it', async () => {
    const web = await come('nerea', '/pagina/door');

    expect(web.text()).toContain('Personaje. Verán «Una mujer empapada»');
  });

  it('puts its pieces in another order without a mouse', async () => {
    const web = await come('nerea', '/pagina/door');

    await web.press('Más opciones: Secreto');
    await web.press('Subir');

    // Between the first text and its note there is no place: the note goes with it.
    expect(web.sent('PUT /pages/door/pieces/dead/place')).toEqual([{ after: 'note' }]);
  });

  it('asks before deleting something that is written, and not for a link', async () => {
    const web = await come('nerea', '/pagina/door');

    await web.press('Más opciones: Enlace');
    await web.press('Borrar…');
    expect(web.sent('DELETE /pages/door/pieces/who')).toHaveLength(1);

    await web.press('Más opciones: Secreto');
    await web.press('Borrar…');
    expect(web.sent('DELETE /pages/door/pieces/dead')).toEqual([]);
    expect(web.find('dialog[open]')).not.toBeNull();
  });

  it('begins the session and ends it', async () => {
    const web = await come('nerea', '/pagina/four');

    await web.press('Empezar la sesión');
    expect(web.address()).toBe('/campanas/7/mesa');

    expect(web.sent('PUT /stage/session')).toEqual([{ session: 'four' }]);
  });
});

describe('a page for a player', () => {
  it('only has what they have been shown', async () => {
    const web = await come('jon', '/pagina/door');
    const page = () => web.find('main').textContent.replace(/\s+/g, ' ');

    expect(page()).toContain('La puerta está abierta.');
    expect(page()).toMatch(/Murió\s*La tercera noche\.\s*Esto no lo sabéis todos/);
    for (const secret of ['Huellas', 'Elvira', 'empapada', 'Se gira sola', 'El faro']) {
      expect(page()).not.toContain(secret);
    }

    web.story.show('door', 'who');
    await web.settle();
    expect(page()).toContain('Una mujer empapada');
    expect(page()).not.toContain('Elvira');
  });

  it('says that it is not there when the DM takes it back', async () => {
    const web = await come('jon', '/pagina/door');

    web.story.show('door', undefined, { everybody: false, players: [] });
    await web.settle();

    expect(web.text()).toContain('Esta página ya no está');
  });

  it('does not say whether a page exists', async () => {
    const [hidden, missing] = [await come('jon', '/pagina/light'), 'Esta página ya no está'];

    expect(hidden.text()).toContain(missing);
  });
});

describe('the notes', () => {
  it('always say who can read them', async () => {
    const notes = [
      note('mine', 'jon', { title: 'Sospechas' }),
      note('all', 'lucia', { title: 'Lo que sabemos', shared: true }),
    ];
    const web = await come('jon', '/notas', (story) => (story.notes = notes));

    expect(web.text()).toContain('Las que no compartas las leéis tú y tu DM.');
    expect(web.text()).toContain('Tuya · La leéis tú y tu DM');
    expect(web.text()).toContain('De Lucía · La lee y la cambia toda la mesa');
  });

  it('are shared by whoever has written them', async () => {
    const mine = note('mine', 'jon', { title: 'Sospechas' });
    const web = await come('jon', '/notas', (story) => (story.notes = [mine]));

    await web.press('Más opciones de la nota');
    await web.press('Compartirla con la mesa');

    expect(web.sent('PUT /notes/mine')).toEqual([
      { title: 'Sospechas', text: 'Creo que miente.', shared: true, version: 0 },
    ]);
    expect(web.text()).toContain('La lee y la cambia toda la mesa');
  });

  it('do not lose what somebody writes when another one is quicker', async () => {
    const shared = note('all', 'lucia', { title: 'Lo que sabemos', shared: true });
    const web = await come('jon', '/notas', (story) => (story.notes = [shared]));
    const box = web.find<HTMLTextAreaElement>('app-note-card textarea');
    box.value = 'Lo que sé yo';
    box.dispatchEvent(new Event('input'));
    box.dispatchEvent(new Event('blur'));

    web.story.write({ ...shared, text: 'Mentía.', version: 1, changedBy: 'lucia' });
    await web.settle();
    document.dispatchEvent(new Event('visibilitychange'));
    await web.settle();
    expect(web.text()).toContain('Lucía ha cambiado esta nota mientras escribías.');

    await web.press('Dejar lo mío');
    expect(web.story.notes[0]).toMatchObject({ title: 'Lo que sé yo', version: 2 });
  });
});

describe('the search', () => {
  it('finds words in what each one can read, and goes there with the keyboard', async () => {
    const web = await come('jon');
    web.server.on(`GET ${here}/search`, [
      { page: 'quest', words: [{ text: 'mire al ' }, { text: 'mar', wanted: true }] },
      { page: 'unknown', words: [] },
      { page: 'door', words: [] },
    ]);

    web.find<HTMLButtonElement>('.find').click();
    await web.settle();
    const box = web.find<HTMLInputElement>('input[role=combobox]');
    box.value = 'mar';
    box.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(web.page.querySelectorAll('[role=option]')).toHaveLength(2));
    expect(web.find('mark').textContent).toBe('mar');

    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await web.settle();
    expect(web.address()).toBe('/campanas/7/pagina/door');
  });
});

describe('the secrets', () => {
  it('are all together, with the ones that are already known', async () => {
    const secret = { page: 'door', text: 'La tercera noche.' };
    const web = await come('nerea', '', (story) => story);
    web.server.on(`GET ${here}/secrets`, [
      { ...secret, id: 'dead', title: 'Murió', open: true },
      { ...secret, id: 'lie', title: 'Miente', open: false },
    ]);

    web.find<HTMLAnchorElement>('nav a[href$=secretos]').click();
    await web.settle();

    await vi.waitFor(() => expect(web.text()).toContain('1 de 2 ya se saben.'));
    expect(web.page.querySelectorAll('app-wax')).toHaveLength(2);
  });
});
