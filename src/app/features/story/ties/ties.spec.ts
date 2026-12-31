import { everybody } from '../../../../testing/pretend-story';
import { ALDRIC } from '../../../../testing/pretend-party';
import { openIn } from '../../../../testing/campaign';

type Story = Awaited<ReturnType<typeof openIn>>['story'];

/** Brais is the father of Elvira, and only the DM knows it. Everybody knows that she lives in the lighthouse. */
function family(story: Story): void {
  story
    .add('PERSON', 'brais', 'Brais', { readers: everybody })
    .add('PERSON', 'elvira', 'Elvira', { readers: everybody })
    .add('PLACE', 'faro', 'El faro', { readers: everybody })
    .add('FACTION', 'miran', 'Los que miran')
    .tie('father', ['brais', 'es el padre de', 'elvira'], { back: 'es hija de', kind: 'FAMILY' })
    .tie('home', ['elvira', 'vive en', 'faro'], { kind: 'WHERE', readers: everybody })
    .tie('serves', ['elvira', 'sirve a', 'miran'], { kind: 'COMMAND', readers: everybody });
}

async function open(me: string, address = '/relaciones') {
  const web = await openIn(address, { me, prepare: family });
  if (address.startsWith('/relaciones')) {
    await vi.waitFor(() => expect(web.all('.node').length).toBeGreaterThan(1));
  }
  return web;
}
type Web = Awaited<ReturnType<typeof open>>;
const names = ({ all }: Web) =>
  all('.node b')
    .map((name) => name.textContent)
    .sort();
const words = ({ all }: Web) =>
  all('.tag')
    .map((tag) => tag.textContent?.trim())
    .sort();

describe('the relations', () => {
  it('begin with whoever has most to do with everybody, and what is around them', async () => {
    const web = await open('nerea');

    expect(web.find('.middle b').textContent).toBe('Elvira');
    expect(names(web)).toEqual(['Brais', 'El faro', 'Elvira', 'Los que miran']);
    expect(words(web)).toEqual(['es hija de', 'sirve a', 'vive en']);
  });

  it('only show a player what they know', async () => {
    const web = await open('jon');

    expect(names(web)).toEqual(['El faro', 'Elvira']);
    expect(words(web)).toEqual(['vive en']);
    expect(web.text()).not.toContain('Los que miran');
    expect(web.all('button.tag')).toHaveLength(0);
  });

  it('take whoever is touched to the middle', async () => {
    const web = await open('nerea');

    await web.click(web.all('.node').find((node) => node.textContent?.includes('Brais'))!);

    expect(web.find('.middle b').textContent).toBe('Brais');
    expect(names(web)).toEqual(['Brais', 'Elvira']);
    expect(words(web)).toEqual(['es el padre de']);
  });

  it('leave out what is not wanted', async () => {
    const web = await open('nerea');

    await web.click(web.all('.kinds button').find((it) => it.textContent?.includes('Facciones'))!);

    expect(names(web)).toEqual(['Brais', 'El faro', 'Elvira']);
  });

  it('can be seen all at once, and each one by itself', async () => {
    const web = await open('nerea', '/relaciones?cielo');
    expect(names(web)).toHaveLength(4);
    expect(words(web)).toEqual([]);

    await web.click(web.all('.node').find((node) => node.textContent?.includes('El faro'))!);

    expect(web.find('.card').textContent).toContain('El faro');
    expect(words(web)).toEqual(['vive en']);
  });

  it('write themselves the other way round when they are the usual ones', async () => {
    const web = await open('nerea', '/pagina/brais');
    const button = web.all('app-page-ties button').find((it) => it.textContent?.includes('+'))!;
    await web.click(button);

    const [first, second] = web.all('dialog .line input') as HTMLInputElement[];
    const write = async (box: HTMLInputElement, text: string) => {
      box.value = text;
      box.dispatchEvent(new Event('input'));
      await web.settle();
    };
    await write(first, 'es la madre de');
    await write(second, 'el FARO');
    expect(web.find<HTMLInputElement>('dialog .back input').value).toBe('es hijo de');
    await web.click(web.all('dialog button').find((it) => it.textContent?.includes('Guardar'))!);

    expect(web.sent('POST /ties')).toEqual([
      expect.objectContaining({
        ...{ from: { page: 'brais' }, to: { page: 'faro' }, kind: 'FAMILY' },
        ...{ words: 'es la madre de', back: 'es hijo de' },
        readers: { everybody: false, players: [] },
      }),
    ]);
    expect(web.find('app-page-ties').textContent).toContain('es la madre de');
  });

  const mine = (story: Story) => {
    family(story);
    story.party.with(ALDRIC, 'jon');
  };

  it('are not written by a player about somebody else', async () => {
    const web = await openIn('/pagina/elvira', { prepare: mine });

    await vi.waitFor(() => expect(web.find('app-page-ties').textContent).toContain('vive en'));
    expect(web.all('app-page-ties button')).toHaveLength(0);
  });

  it('are written by a player about their character', async () => {
    const web = await openIn(`/personaje/${ALDRIC}`, { prepare: mine });

    expect(web.find('app-page-ties').textContent).toContain('+ Relación');
  });
});
