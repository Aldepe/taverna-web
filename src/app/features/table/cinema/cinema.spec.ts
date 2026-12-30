import { open, PretendServer } from '../../../../testing/pretend-server';
import { everybody, piece, PretendStory } from '../../../../testing/pretend-story';

const here = '/api/v1/campaigns/7';
const nobody = { everybody: false, players: [] };
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
];
/** Longer than what it waits to know whether something has to be held up. */
const MOMENT = 400;

const theStory = (me: string) =>
  new PretendStory(me, me === 'nerea')
    .add('SCENE', 'door', 'La puerta del faro', {
      ...{ picture: 'faro', weather: 'RAIN', playersTitle: 'Una puerta', map: 'cave' },
      pieces: [
        piece('TEXT', 'aloud', { text: 'La puerta está **abierta**.', readers: everybody }),
        piece('NOTE', 'note', { text: 'Solo para mí.' }),
        piece('LINK', 'who', { link: 'elvira' }),
        piece('LINK', 'letter', { link: 'book' }),
        piece('TEXT', 'reply', { text: '«No la he girado yo».', cue: 'Si preguntan' }),
        piece('SECRET', 'dead', { title: 'Murió la tercera noche', text: 'En la cala.' }),
      ],
    })
    .add('SCENE', 'light', 'Arriba, la luz')
    .add('PERSON', 'elvira', 'Elvira, la farera', {
      playersTitle: 'Una mujer empapada',
      pieces: [piece('NOTE', 'voice', { text: 'Habla despacio.' })],
    })
    .add('DOCUMENT', 'book', 'El cuaderno', {
      pieces: [piece('TEXT', 'night', { text: 'Noche primera.', readers: everybody })],
    })
    .add('SESSION', 'four', 'Sesión 4', {
      pieces: [
        piece('LINK', 'plan1', { link: 'door', done: true }),
        piece('LINK', 'plan2', { link: 'light' }),
      ],
    });

async function sit(me = 'jon', prepare: (story: PretendStory) => void = () => 0) {
  const story = theStory(me);
  prepare(story);
  const dm = me === 'nerea';
  const account = { id: me, email: 'one@example.com', name: me };
  const map = {
    ...{ id: 'coast', name: 'La costa', image: 'i', width: 2400, height: 1500, version: 0 },
    grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
    ...{ tokens: [], drawings: [], stamp: 10 },
  };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', members: [] })
    .on(`GET ${here}/table`, {
      ...{ map: 'coast', playersDraw: false, dm, stamp: 10 },
      healthShown: { enemies: 'WORD', companions: 'WORD' },
    })
    .on(`GET ${here}/maps/coast`, map)
    .on(`GET ${here}/maps`, [
      { id: 'coast', name: 'La costa', image: 'i' },
      { id: 'cave', name: 'La cueva', image: 'c' },
    ])
    .on(`PUT ${here}/table/map`, null)
    .tells('7', story);
  const web = await open(server, '/campanas/7/mesa');
  await vi.waitFor(() => expect(web.has('Mover')).toBe(true));
  server.live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = (what: string) => web.page.querySelector<HTMLElement>(what);
  const read = (what: string) => find(what)?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  return {
    ...{ ...web, server, story, find, read },
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    async after(work: () => void, time = 0) {
      work();
      await new Promise((done) => setTimeout(done, time));
      await web.settle();
    },
  };
}

beforeEach(() => localStorage.clear());

describe('a scene on the screen', () => {
  it('takes the place of the map, and only has what has been shown', async () => {
    const web = await sit();

    await web.after(() => web.story.present('door'));

    expect(web.read('app-cinema h1')).toBe('Una puerta');
    expect(web.read('app-cinema .text .spoken')).toBe('La puerta está abierta.');
    expect(web.find('.play')!.hasAttribute('inert')).toBe(true);
    expect(web.read('app-cinema')).not.toMatch(/Elvira|empapada|cuaderno|girado|Murió/);
    expect(document.title).toBe('Una puerta · Taverna');
    expect(web.read('.play + .spoken')).toBe('En pantalla: Una puerta');

    await web.after(() => web.story.present());
    expect(web.find('app-cinema')).toBeNull();
    expect(web.find('.play')!.hasAttribute('inert')).toBe(false);
  });

  it('is only asked for once, because each message brings all of it', async () => {
    const web = await sit('jon', (story) => story.present('door'));

    await web.after(() => web.story.show('door', 'who'), MOMENT);
    await web.after(() => web.story.show('door', 'reply'));

    expect(web.sent('GET /pages/door')).toHaveLength(1);
  });

  it('writes what is new, and what was already there is just there', async () => {
    const web = await sit('jon', (story) => story.present('door'));
    const still = () =>
      [...web.page.querySelectorAll('app-said')].map((each) => each.classList.contains('still'));
    expect(still()).toEqual([true]);

    await web.after(() => web.story.show('door', 'reply'));

    expect(still()).toEqual([true, false]);
    expect(web.read('.now .spoken')).toBe('«No la he girado yo».');
  });

  it('brings in the people, by the name that the players know', async () => {
    const web = await sit('jon', (story) => story.present('door'));

    await web.after(() => web.story.show('door', 'who'), MOMENT);

    expect(web.read('app-cast p')).toBe('Una mujer empapada');
    expect(web.find('app-held')).toBeNull();
  });

  it('holds up a letter, and keeps it to be read again', async () => {
    const web = await sit('jon', (story) => story.present('door'));

    await web.after(() => web.story.show('door', 'letter'), MOMENT);
    expect(web.read('app-held h2')).toBe('El cuaderno');
    expect(web.read('app-held')).toContain('Noche primera.');
    expect(document.activeElement?.textContent).toBe('Dejarlo');

    await web.press('Dejarlo');
    expect(web.find('app-held')).toBeNull();
    await web.press('El cuaderno');
    expect(web.find('app-held')).not.toBeNull();
  });

  it('breaks the seal of a secret', async () => {
    const web = await sit('jon', (story) => story.present('door'));
    expect(web.find('app-breaking-seal')).toBeNull();

    await web.after(() => web.story.show('door', 'dead'));

    expect(web.find('app-breaking-seal')).not.toBeNull();
    expect(web.read('.now .spoken')).toBe('Murió la tercera noche. En la cala.');
  });

  it('says that something is not for everybody, but not for whom', async () => {
    const onlyJon = { everybody: false, players: ['jon'] };
    const web = await sit('jon', (story) => story.present('door'));

    await web.after(() => web.story.show('door', 'reply', onlyJon));

    expect(web.read('.now .aside')).toBe('Esto no lo ven todos.');
  });

  it('takes away what the DM takes back, although somebody is looking at it', async () => {
    const web = await sit('jon', (story) => story.present('door'));
    await web.after(() => web.story.show('door', 'letter'), MOMENT);

    await web.after(() => web.story.show('book', undefined, nobody));

    expect(web.find('app-held')).toBeNull();
    expect(web.has('El cuaderno')).toBe(false);
  });
});

describe('something that is shown while the map is on the table', () => {
  it('is held up over it', async () => {
    const web = await sit();

    await web.after(() => web.story.show('elvira'), MOMENT);

    expect(web.read('app-held h2')).toBe('Una mujer empapada');
    expect(web.find('.play')!.hasAttribute('inert')).toBe(true);
    web.find('app-held')!.click();
    await web.settle();
    expect(web.find('app-held')).toBeNull();
  });

  it('can be only a part of a scene', async () => {
    const web = await sit();

    await web.after(() => web.story.show('door', 'reply'), MOMENT);

    expect(web.read('app-held')).toContain('«No la he girado yo».');
    expect(web.read('app-held')).not.toContain('está abierta');
  });

  it('is not a scene that is about to be on the screen', async () => {
    const web = await sit();

    await web.after(() => web.story.present('door'), MOMENT);

    expect(web.find('app-cinema')).not.toBeNull();
    expect(web.find('app-held')).toBeNull();
  });

  it('is never held up for the DM, who has just done it', async () => {
    const web = await sit('nerea');

    await web.after(() => web.story.show('elvira'), MOMENT);

    expect(web.find('app-held')).toBeNull();
  });
});

describe('the script', () => {
  it('is only for the DM', async () => {
    const web = await sit('jon', (story) => story.present('door'));

    expect(web.find('app-script')).toBeNull();
    expect(web.has('Guion, fichas y reglas')).toBe(false);
  });

  it('begins at the next scene of the session, and nobody knows where the DM is', async () => {
    const web = await sit('nerea', (story) => story.play('four'));

    // It is not the first scene of the story, because that one has already been played.
    await web.press('Guion, fichas y reglas');
    expect(web.read('app-script h2')).toBe('Arriba, la luz');
    expect(web.read('app-script')).toContain('Sesión 4 · Escena 2 de 2');

    await web.press('Escena anterior');
    expect(web.read('app-script h2')).toBe('La puerta del faro');
    expect(web.read('app-script')).toContain('Solo para mí.');
    expect(web.server.requests.filter(({ what }) => what.startsWith('PUT'))).toEqual([]);
  });

  it('shows the scene and what is in it, one thing at a time', async () => {
    const web = await sit('nerea', (story) => story.play('four'));
    await web.press('Guion, fichas y reglas');
    await web.press('Escena anterior');

    web.find('app-script .present')!.click();
    await web.settle();
    expect(web.sent('PUT /stage/scene')).toEqual([{ scene: 'door' }]);
    // The DM sees the same as the players: their names, and nothing that they do not see.
    expect(web.read('app-cinema h1')).toBe('Una puerta');
    expect(web.read('app-cinema .words')).not.toContain('girado');

    await web.press('Mostrar: Elvira, la farera');
    await web.press('Romper el sello: Murió la tercera noche');
    expect(web.read('app-cast p')).toBe('Una mujer empapada');
    expect(web.read('app-cinema .now .spoken')).toBe('Murió la tercera noche. En la cala.');
  });

  it('tells the DM who sees something', async () => {
    const web = await sit('nerea', (story) => story.present('door'));

    await web.press('Elegir quién ve: Leer en voz alta');
    web.find('app-script-piece .slip input')!.click();
    await web.settle();

    expect(web.sent('PUT /pages/door/pieces/aloud/readers')).toEqual([nobody]);
  });

  it('has what the DM knows about somebody', async () => {
    const web = await sit('nerea', (story) => story.present('door'));
    const who = () => web.find('app-script-piece.LINK .who')!;

    who().click();
    await web.settle();

    expect(who().getAttribute('aria-expanded')).toBe('true');
    expect(web.read('app-script-piece .inside')).toContain('Habla despacio.');
  });

  it('goes to the map of the scene', async () => {
    const web = await sit('nerea', (story) => story.present('door'));

    expect(web.read('app-script footer')).toBe('Ir al mapa La cueva');
    web.find('app-script footer button')!.click();
    await web.settle();

    expect(web.sent('PUT /table/map')).toEqual([{ map: 'cave' }]);
  });

  it('goes on with another scene if the one that the DM reads is deleted', async () => {
    const web = await sit('nerea');
    await web.press('Guion, fichas y reglas');
    expect(web.read('app-script h2')).toBe('La puerta del faro');

    await web.after(() => void web.story.answer('DELETE /pages/door', undefined));

    expect(web.read('app-script h2')).toBe('Arriba, la luz');
  });

  it('ends the session', async () => {
    const web = await sit('nerea', (story) => story.play('four'));
    await web.press('Guion, fichas y reglas');

    await web.press('Ir a otra escena, o terminar');
    await web.press('Terminar la sesión');

    expect(web.sent('PUT /stage/session')).toEqual([{}]);
  });

  it('does not take the keys of the map from whoever is using it', async () => {
    const web = await sit('nerea');
    await web.press('Guion, fichas y reglas');

    web
      .find('app-script .pieces')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
    await web.settle();

    expect(web.find('app-toolbar [aria-pressed=true]')!.getAttribute('aria-label')).toBe('Mover');
  });
});
