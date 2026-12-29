import { open, PretendServer, refuses } from '../../../testing/pretend-server';
import { PretendStory } from '../../../testing/pretend-story';
import { pretendToken } from '../../../testing/pretend-token';

const nerea = { id: 'nerea', email: 'nerea@example.com', name: 'Nerea' };
const jon = { id: 'jon', email: 'jon@example.com', name: 'Jon' };
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: false },
];

const coast = {
  ...{ id: 'coast', name: 'La costa', image: 'i', width: 2400, height: 1500, version: 0 },
  grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
  tokens: [
    pretendToken('aldric', 'Sir Aldric', { x: 150, y: 250, owner: 'jon', points: 38, most: 44 }),
    pretendToken('goblin', 'Trasgo', { x: 450, y: 250 }),
  ],
  drawings: [],
  stamp: 10,
};
const here = '/api/v1/campaigns/7';
const healthShown = { enemies: 'WORD', companions: 'WORD' };

/** Without a graphics card, as here, everything works except the map itself. */
async function sit({ as = nerea, empty = false, playersDraw = false } = {}) {
  const dm = as === nerea;
  const server = new PretendServer()
    .on('GET /api/v1/session', { account: as, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', members: [], role: 'DM' })
    .on(`GET ${here}/table`, {
      ...{ map: empty ? undefined : 'coast', playersDraw, dm, stamp: 10 },
      healthShown,
    })
    .on(`GET ${here}/maps/coast`, coast)
    .on(`GET ${here}/maps/cave`, { ...coast, id: 'cave', name: 'La cueva', tokens: [] })
    .on(`GET ${here}/maps`, [
      { id: 'coast', name: 'La costa', image: 'i' },
      { id: 'cave', name: 'La cueva', image: 'c' },
    ])
    .on(`GET ${here}/token-images`, [{ id: 'skull', name: 'Esqueleto' }])
    .tells('7', new PretendStory(as.id, dm));
  const web = await open(server, '/campanas/7/mesa');
  const { live } = server;
  await vi.waitFor(() => expect(web.has('Mover') || web.text().includes('No se puede')).toBe(true));
  live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  return {
    ...{ ...web, server, live, find },
    tokens: () =>
      [...web.page.querySelectorAll('button.token')].map((each) => each.getAttribute('aria-label')),
    async key(on: string, key: string) {
      find(on).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await web.settle();
    },
    async choose(name: string) {
      const all = [...web.page.querySelectorAll<HTMLElement>('button.token')];
      all.find((each) => each.getAttribute('aria-label')!.startsWith(name))!.focus();
      await web.settle();
    },
    async change(control: string, value: string) {
      const field = find<HTMLSelectElement>(control);
      field.value = value;
      field.dispatchEvent(new Event('change'));
      await web.settle();
    },
  };
}

describe('the page of the table', () => {
  it('gives a player the tools, and not what is only for the DM', async () => {
    const web = await sit({ as: jon });

    expect(web.has('Medir')).toBe(true);
    expect(web.has('Mapas')).toBe(false);
    expect(web.server.received(`GET ${here}/maps`)).toEqual([]);
    expect(document.title).toBe('La costa · Taverna');
    expect(web.find('app-people').textContent).toContain('Jon , sin conexión');
  });

  it('says what each token is, for whoever does not see the map', async () => {
    const web = await sit();

    expect(web.tokens()).toEqual([
      'Sir Aldric, 38 de 44, columna 2, fila 3, de Jon',
      'Trasgo, columna 5, fila 3',
    ]);
  });

  it('explains why it cannot be opened', async () => {
    const server = new PretendServer().on('GET /api/v1/session', {
      ...{ account: jon, firstAccount: false },
    });
    server.live.judge = () => 'CAMPAIGN_NOT_FOUND';
    server.on(`GET ${here}`, refuses(404, 'CAMPAIGN_NOT_FOUND'));

    const web = await open(server, '/campanas/7/mesa');
    await vi.waitFor(() => expect(web.text()).toContain('Esta campaña no existe'));
  });

  it('tells a player to wait when there is no map', async () => {
    const web = await sit({ as: jon, empty: true });

    expect(web.text()).toContain('Cuando tu DM ponga un mapa, aparecerá aquí.');
    expect(web.has('Ver los mapas')).toBe(false);
  });

  it('lets the DM look at another map and take everybody there', async () => {
    const web = await sit();
    web.server.on(`PUT ${here}/table/map`, null);

    await web.press('Mapas');
    web.find<HTMLElement>('app-maps-panel li:nth-child(2) button').click();
    await web.settle();
    expect(web.text()).toContain('Este mapa solo lo ves tú. Los jugadores están en «La costa».');

    await web.press('Ponerlo en la mesa');
    expect(web.server.received(`PUT ${here}/table/map`)).toEqual([{ map: 'cave' }]);
  });
});

describe('the keyboard', () => {
  it('chooses tokens, moves them and takes them away', async () => {
    const web = await sit();
    await web.choose('Trasgo');
    expect(web.find<HTMLInputElement>('app-creature-sheet .name').value).toBe('Trasgo');

    await web.key('button.token', 'ArrowDown');
    await web.key('button.token', 'Delete');

    expect(web.live.commands).toMatchObject([
      { type: 'MOVE_TOKEN', token: 'goblin', x: 450, y: 350 },
      { type: 'REMOVE_TOKEN', token: 'goblin' },
    ]);
  });

  it('does not take the letters of whoever is writing', async () => {
    const web = await sit();
    await web.choose('Trasgo');

    await web.key('app-creature-sheet .name', 'm');
    await web.key('app-creature-sheet .name', 'Delete');
    expect(web.find('[aria-pressed=true]').getAttribute('aria-label')).toBe('Mover');
    expect(web.live.commands).toEqual([]);

    await web.key('app-board .surface', 'm');
    expect(web.find('app-toolbar [aria-pressed=true]').getAttribute('aria-label')).toBe('Medir');
  });
});

describe('the card of a token', () => {
  it('changes it, and shows how it still is when that is not possible', async () => {
    const web = await sit();
    await web.choose('Trasgo');

    await web.change('#token-owner', 'jon');
    expect(web.live.commands.at(-1)).toMatchObject({ type: 'EDIT_CREATURE', owner: 'jon' });

    web.live.judge = () => 'TOKEN_CHANGED';
    await web.change('#token-size', '3');
    expect(web.find<HTMLSelectElement>('#token-size').value).toBe('1');
    expect(web.text()).toContain('Alguien ha sido más rápido con esta ficha.');
  });

  it('only tells a player whose it is', async () => {
    const web = await sit({ as: jon });

    await web.choose('Trasgo');
    expect(web.find('app-creature-sheet').textContent).toContain(
      'La lleva quien dirige la campaña.',
    );
    await web.choose('Sir Aldric');
    expect(web.find('app-creature-sheet').textContent).toContain('Es tuya.');
    expect(web.has('Quitar')).toBe(false);
  });
});

describe('drawing', () => {
  it('is over as soon as the DM says so', async () => {
    const web = await sit({ as: jon, playersDraw: true });
    await web.press('Dibujar');
    expect(web.find('app-ink-panel')).not.toBeNull();

    web.live.says({ type: 'TABLE', stamp: 11, map: 'coast', playersDraw: false, healthShown });
    await web.settle();
    expect(web.find('app-ink-panel')).toBeNull();

    await web.press('Dibujar');
    expect(web.text()).toContain('Ahora solo dibuja tu DM.');
  });
});

describe('the grid', () => {
  it('is saved with everything that was changed, or it stays as it was', async () => {
    const web = await sit();
    web.server.on(`PUT ${here}/maps/coast`, null);
    await web.press('Cuadrícula');

    await web.press('Más Tamaño (píxeles)');
    await web.press('Dejarla como estaba');
    await web.press('Más A la derecha');
    await web.press('Guardar');

    expect(web.server.received(`PUT ${here}/maps/coast`)).toEqual([
      { name: 'La costa', version: 0, grid: { ...coast.grid, x: 1 } },
    ]);
  });
});
