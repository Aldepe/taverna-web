import { openIn } from '../../../testing/campaign';
import { pin, route } from '../../../testing/pretend-atlas';
import { everybody, piece } from '../../../testing/pretend-story';
import { guessMark } from './world';

type Story = Awaited<ReturnType<typeof openIn>>['story'];

/** A coast with a harbour, a lighthouse and a cave that only the DM knows. The group is at the harbour. */
function coast(story: Story): void {
  story
    .add('PLACE', 'cape', 'Cabo Hondo', { readers: everybody })
    .add('PLACE', 'light', 'El faro', {
      ...{ readers: everybody, map: 'battle' },
      pieces: [piece('TEXT', 'words', { text: 'Alumbra hacia tierra.', readers: everybody })],
    })
    .add('PLACE', 'lamp', 'La sala de la lámpara', { parent: 'light', readers: everybody })
    .add('PLACE', 'cave', 'La cueva de la marea')
    .add('PERSON', 'elvira', 'Elvira', { readers: everybody })
    .tie('home', ['elvira', 'vive en', 'light'], { kind: 'WHERE', readers: everybody });
  story.atlas
    .with('coast', 'Costa de Sal', {
      kilometres: 240,
      pins: [
        pin('cape', 400, 900, 'PORT', 3),
        pin('light', 1200, 500, 'LIGHTHOUSE', 3),
        pin('cave', 1100, 800, 'CAVE'),
      ],
      routes: [route('road', ['cape', 'light'], [800, 700]), route('steps', ['light', 'cave'])],
      banner: { x: 400, y: 900, place: 'cape' },
    })
    .with('inside', 'El faro por dentro', { place: 'light', shown: false });
}

async function open(me: string, address = '/mapa') {
  const web = await openIn(address, { me, prepare: coast });
  await vi.waitFor(() => expect(web.all('app-places-list li').length).toBeGreaterThan(0));
  return web;
}
type Web = Awaited<ReturnType<typeof open>>;
const places = ({ all }: Web) =>
  all('app-places-list li button > span').map((it) => it.textContent);
const press = async (web: Web, words: string) => {
  const button = web.all('button').find((it) => it.textContent?.includes(words));
  await web.click(button ?? words);
};

describe('the map of the world', () => {
  it('says where everything is, also to whoever cannot see the drawing', async () => {
    const web = await open('nerea');

    expect(web.find('h1').textContent).toBe('Costa de Sal');
    expect(places(web)).toEqual(['Cabo Hondo', 'El faro', 'La cueva de la marea']);
    const cave = web.all('.place').find((it) => it.textContent?.includes('cueva'))!;
    expect(cave.getAttribute('aria-label')).toBe(
      'La cueva de la marea, cueva, los jugadores no lo ven',
    );
    expect(web.text()).toContain('Este navegador no puede dibujar el mapa');
  });

  it('only has what a player knows', async () => {
    const web = await open('jon');

    expect(places(web)).toEqual(['Cabo Hondo', 'El faro']);
    expect(web.all('app-world-tools')).toHaveLength(0);
    expect(web.text()).not.toContain('cueva');
    expect(web.text()).not.toContain('por dentro');
  });

  it('unrolls what is known of a place', async () => {
    const web = await open('nerea');

    await press(web, 'El faro');
    await vi.waitFor(() => expect(web.find('app-place-sheet').textContent).toContain('Alumbra'));

    const sheet = web.find('app-place-sheet').textContent;
    expect(sheet).toMatch(/Quién está aquí[^]*Elvira[^]*vive en[^]*Dentro/);
    expect(sheet).toMatch(/Dentro[^]*La sala de la lámpara/);
    expect(sheet).toContain('Llevar al grupo');
    expect(sheet).toContain('2 días y medio');
    expect(sheet).toContain('Entrar en su mapa');
    expect(sheet).toContain('Su mapa a la mesa');
  });

  it('takes the group by the roads', async () => {
    const web = await open('nerea');
    await press(web, 'La cueva de la marea');

    await press(web, 'Llevar al grupo');

    expect(web.sent('PUT /atlas/coast/banner')).toEqual([{ place: 'cave', by: ['road', 'steps'] }]);
    await vi.waitFor(() =>
      expect(web.all('.place').at(-1)!.getAttribute('aria-label')).toContain('aquí está el grupo'),
    );
  });

  it('goes into the map of a place and comes back', async () => {
    const web = await open('nerea', '/mapa?lugar=light');

    await press(web, 'Entrar en su mapa');
    expect(web.find('h1').textContent).toBe('El faro por dentro');
    expect(web.text()).toContain('Los jugadores no ven este mapa');

    await web.click('.up');
    expect(web.find('h1').textContent).toBe('Costa de Sal');
  });

  it('shows a player what appears while they are looking', async () => {
    const web = await open('jon');

    web.story.show('cave');
    await vi.waitFor(() => expect(places(web)).toContain('La cueva de la marea'));

    web.story.atlas.answer('PUT', ['coast'], {
      ...{ name: 'Costa de Sal', shown: false, version: 0 },
    });
    await web.settle();
    expect(web.text()).toContain('Aquí estará el mapa');
  });

  it('is shown to the players when the DM says', async () => {
    const web = await open('nerea');
    await web.click('[aria-label="Este mapa"]');
    expect(web.text()).toContain('Los jugadores ven este mapa.');

    await press(web, 'Dejar de enseñarlo');

    expect(web.sent('PUT /atlas/coast')).toEqual([
      expect.objectContaining({ name: 'Costa de Sal', kilometres: 240, shown: false, version: 0 }),
    ]);
    await vi.waitFor(() => expect(web.text()).toContain('Este mapa solo lo ves tú.'));
  });

  it('chooses the drawing that somebody would choose', () => {
    const names = ['El faro', 'Cala Negra', 'La Torre del Vigía', 'San Telmo', 'Villalba', 'Aldea'];

    expect(names.map(guessMark)).toEqual([
      ...['LIGHTHOUSE', 'PORT', 'TOWER', 'TEMPLE', 'CITY', 'VILLAGE'],
    ]);
    expect(guessMark('Montes del Cuervo')).toBe('REGION');
  });
});
