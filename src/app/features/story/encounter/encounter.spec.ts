import { entryOf } from '../../../../testing/pretend-catalogue';
import { open, PretendServer, refuses } from '../../../../testing/pretend-server';
import { PretendStory } from '../../../../testing/pretend-story';

const here = '/api/v1/campaigns/7';
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
];
const merrow = entryOf('Merrow').id;

async function come(address: string, prepare: (story: PretendStory) => void = () => 0) {
  const story = new PretendStory('nerea', true)
    .add('ENCOUNTER', 'fight', 'Lo que sube', { status: 'READY', map: 'coast' })
    .add('PERSON', 'ilse', 'Capitana Ilse')
    .add('PERSON', 'tomas', 'Tomás', { entry: merrow });
  story.encounters.with('fight', 'Guerrero sahuagin', 3).with('fight', 'Merrow');
  prepare(story);
  const account = { id: 'nerea', email: 'one@example.com', name: 'Nerea' };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', description: '' })
    .on(`GET ${here}/maps`, [{ id: 'coast', name: 'La costa', image: 'i' }])
    .on(`GET ${here}/maps/coast`, {
      ...{ id: 'coast', name: 'La costa', image: 'i', width: 2400, height: 1500, version: 0 },
      grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
      ...{ tokens: [], drawings: [], stamp: 1 },
    })
    .on(`GET ${here}/token-images`, [])
    .tells('7', story);
  const web = await open(server, `/campanas/7${address}`);
  await vi.waitFor(() => expect(web.text()).not.toContain('Abriendo la campaña'));
  server.live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  const all = (what: string) => [...web.page.querySelectorAll<HTMLElement>(what)];
  return {
    ...{ ...web, server, story, find, all },
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    async over(label: string, text: string) {
      const box = find<HTMLInputElement>(`[aria-label="${label}"]`);
      box.value = text;
      for (const event of ['input', 'change', 'blur']) {
        box.dispatchEvent(new Event(event));
      }
      await web.settle();
    },
    async key(on: HTMLElement, key: string) {
      on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await web.settle();
    },
  };
}

beforeEach(() => localStorage.clear());

describe('the page of an encounter', () => {
  it('says who they are, and how hard it is going to be', async () => {
    const web = await come('/pagina/fight');

    expect(web.find('app-encounter-desk ul').textContent).toContain('Desafío 1/2 · 100 PX');
    expect(web.find('app-weight').textContent).toContain('Dificultad moderada');
    expect(web.find('app-weight').textContent).toContain('750 PX');
    // Nobody can be shown an encounter.
    expect(web.has('Mostrar: esta página')).toBe(false);
  });

  it('changes how many there are, what they are called and how strong they are', async () => {
    const web = await come('/pagina/fight');

    await web.press('Más Merrow');
    await web.press('Más Merrow');
    await web.over('Nombre de Merrow', 'El de la cicatriz');
    await web.over('Puntos de golpe de El de la cicatriz', '60');

    const [, enemy] = web.story.encounters.of('fight').enemies;
    expect(enemy).toMatchObject({ count: 3, name: 'El de la cicatriz', hitPoints: 60 });

    // Without a number, it has the one of its monster again.
    await web.over('Puntos de golpe de El de la cicatriz', '');
    expect(web.story.encounters.of('fight').enemies[1].hitPoints).toBeUndefined();
  });

  it('is for some characters of a level', async () => {
    const web = await come('/pagina/fight');

    await web.press('Más nivel');
    await web.press('Más personajes');

    expect(web.sent('PUT /encounters/fight/party')).toEqual([
      { characters: 4, level: 4 },
      { characters: 5, level: 4 },
    ]);
    expect(web.find('app-weight b').textContent).toBe('Dificultad baja');
  });

  it('can have somebody of the story, if they have the sheet of a monster', async () => {
    const web = await come('/pagina/fight');

    await web.press('+ Alguien de la historia');
    web.all('app-link-picker li button')[0].click();
    await web.settle();
    expect(web.text()).toContain('Este personaje no tiene ficha.');
    expect(web.story.encounters.of('fight').enemies).toHaveLength(2);

    await web.press('+ Alguien de la historia');
    web.all('app-link-picker li button')[1].click();
    await web.settle();
    expect(web.story.encounters.of('fight').enemies[2]).toMatchObject({
      ...{ name: 'Tomás', person: 'tomas', monster: merrow },
    });
  });

  it('goes back to what the server has when something cannot be', async () => {
    const web = await come('/pagina/fight');
    const [{ id }] = web.story.encounters.of('fight').enemies;
    web.server.on(`PUT ${here}/encounters/fight/enemies/${id}`, refuses(409, 'TOO_MANY_ENEMIES'));

    await web.press('Más Guerrero sahuagin');

    expect(web.text()).toContain('caben 30 enemigos distintos');
    expect(web.find('app-encounter-desk app-steps b').textContent).toContain('3');
  });

  it('goes to look for more in the bestiary, which knows where to put them', async () => {
    const web = await come('/pagina/fight');

    await web.press('Buscar en el bestiario');

    expect(web.address()).toBe('/campanas/7/bestiario');
    expect(web.find('app-tray h2').textContent.trim()).toBe('Lo que sube');
    expect(web.all('app-tray .foe')).toHaveLength(2);
  });
});

describe('where they wait', () => {
  it('is somewhere of the map, and they go there with a tap or with the keyboard', async () => {
    const web = await come('/pagina/fight');
    const spots = () => web.story.encounters.of('fight').enemies.map(({ spots }) => spots);

    web.all('app-place-enemies .waiting .choice')[1].click();
    await web.settle();
    // It takes up two squares on each side, so it is on a corner of them.
    expect(spots()[1]).toEqual([{ x: 1200, y: 800 }]);
    const merrow = () => web.find('app-place-enemies .map button');
    expect(merrow().getAttribute('aria-label')).toBe('Merrow, columna 13, fila 9');

    await web.key(merrow(), 'ArrowLeft');
    await web.key(merrow(), 'ArrowUp');
    expect(spots()[1]).toEqual([{ x: 1100, y: 700 }]);

    await web.key(merrow(), 'Delete');
    expect(spots()[1]).toEqual([]);
  });

  it('is counted until all of them have a place', async () => {
    const web = await come('/pagina/fight', ({ encounters }) => {
      encounters.of('fight').enemies[1].spots = [{ x: 200, y: 200 }];
    });
    const waiting = () => web.find('app-place-enemies .waiting').textContent;
    expect(waiting()).toContain('×3');

    for (let i = 0; i < 3; i++) {
      web.find('app-place-enemies .waiting .choice').click();
      await web.settle();
    }

    expect(waiting()).toContain('Todos tienen su sitio.');
    await web.press('Quitarlos del mapa');
    expect(web.all('app-place-enemies .map button')).toHaveLength(0);
  });
});

describe('somebody of the story', () => {
  it('can fight with the sheet of a monster', async () => {
    const web = await come('/pagina/ilse');

    await web.press('Darle la ficha de un monstruo');
    web
      .all('app-finder .rows button')
      .find((each) => each.textContent.includes('Merrow'))!
      .click();
    await web.settle();
    expect(web.sent('PUT /pages/ilse/sheet')).toEqual([{ monster: merrow }]);
    expect(web.find('app-fighting-sheet a').textContent).toBe('Merrow');

    await web.press('Quitársela');
    expect(web.sent('PUT /pages/ilse/sheet')[1]).toEqual({ monster: undefined });
  });
});
