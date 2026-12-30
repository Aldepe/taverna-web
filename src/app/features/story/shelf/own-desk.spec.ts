import { openIn, wordsOf } from '../../../../testing/campaign';
import { AddEntryRequest, EditEntryRequest, EntryView } from '../../../core/api/models';

const paladin = {
  ...{ id: 'paladin', kind: 'CLASS', name: 'Paladín', english: 'Paladin' },
  heroClass: { features: [], emblem: { drawing: 'winged-sword', enamel: 'GOLD' } },
} as unknown as EntryView;

const desk = (address = '/clases/escribir', me = 'nerea') =>
  openIn(address, { me, prepare: ({ catalogue }) => catalogue.entries.push(paladin) });

type Web = Awaited<ReturnType<typeof desk>>;

async function paste(web: Web, text: string): Promise<void> {
  const box = web.find<HTMLTextAreaElement>('.paste textarea');
  box.value = text;
  box.dispatchEvent(new Event('input'));
  await web.settle();
}

async function select(web: Web, what: string, value: string): Promise<void> {
  const box = web.find<HTMLSelectElement>(what);
  box.value = value;
  box.dispatchEvent(new Event('change'));
  await web.settle();
}

const OATH = `Juramento de la marea
Suben y bajan con ella.

Nivel 3: Castigo de la marea
Empujas a quien aciertas.

Nivel 7: Aura de espuma
Respiráis bajo el agua.`;

describe('what a DM has in their own books', () => {
  it('is pasted, and it is cut by levels before anybody saves it', async () => {
    const web = await desk();
    await paste(web, OATH);

    const features = web.all('.feature').map((row) => {
      const [level, name] = [row.querySelector('select')!, row.querySelector('input')!];
      return [level.value, name.value];
    });
    expect(features).toEqual([
      ['3', 'Castigo de la marea'],
      ['7', 'Aura de espuma'],
    ]);
    expect(wordsOf(web.find('aside'))).toContain('Castigo de la marea nivel 3');
    expect(web.text()).toContain('Di de qué clase es.');

    await select(web, '#own-class', 'paladin');
    await web.press('Guardar');

    const [saved] = web.sent('POST /entries') as AddEntryRequest[];
    expect(saved.name).toBe('Juramento de la marea');
    expect(saved.sheet.subclass).toMatchObject({
      class: 'paladin',
      text: 'Suben y bajan con ella.',
    });
    expect(web.address()).toBe(`/campanas/7/clases/${saved.id}`);
    expect(web.text()).toContain('Lo has escrito tú');
  });

  it('can be corrected when it has been cut where it should not', async () => {
    const web = await desk();
    await paste(web, OATH);
    await select(web, '#own-class', 'paladin');

    await web.press('Juntar Aura de espuma con el de arriba');
    await web.press('Guardar');

    const [saved] = web.sent('POST /entries') as AddEntryRequest[];
    expect(saved.sheet.subclass!.features).toHaveLength(1);
    expect(saved.sheet.subclass!.features[0].text).toBe(
      'Empujas a quien aciertas.\n\n**Aura de espuma**\n\nRespiráis bajo el agua.',
    );
  });

  it('can be changed afterwards, with the same keys', async () => {
    const web = await desk();
    await paste(web, OATH);
    await select(web, '#own-class', 'paladin');
    await web.press('Guardar');
    const [{ id, sheet }] = web.sent('POST /entries') as AddEntryRequest[];

    await web.press('Cambiarlo');
    await web.fill('Nombre del rasgo', 'Castigo de la pleamar');
    await web.press('Guardar');

    const [edited] = web.sent(`PUT /entries/${id}`) as EditEntryRequest[];
    expect(edited.version).toBe(0);
    expect(edited.sheet.subclass!.features[0]).toMatchObject({
      ...{ name: 'Castigo de la pleamar', key: sheet.subclass!.features[0].key },
    });
  });

  it('can be a spell, and it knows what has to be rolled', async () => {
    const web = await desk('/conjuros/escribir');
    await paste(
      web,
      'Ola\nConjuración de nivel 1 (druida)\nAlcance: 18 m\n\nHace una tirada de salvación de Fuerza. Si falla, sufre 2d8 de daño de frío.',
    );
    await web.press('Guardar');

    const [{ sheet }] = web.sent('POST /entries') as AddEntryRequest[];
    expect(sheet.spell).toMatchObject({
      ...{ level: 1, school: 'CONJURATION', classes: ['DRUID'], range: '18 m' },
      deed: { save: 'STRENGTH', rolls: [{ dice: '2d8', type: 'frío', as: 'DAMAGE' }] },
    });
  });

  it('is only for the DM to write', async () => {
    const web = await desk('/clases/escribir', 'jon');

    expect(web.find('app-own-desk')).toBeNull();
    expect(web.text()).toContain('Esto lo escribe tu DM');
  });
});

describe('the books with an open licence', () => {
  it('come when the DM wants them', async () => {
    const web = await desk('/fuentes');
    const book = () => wordsOf(web.find('app-open-books li'));
    expect(book()).toContain('Tome of Tides 76 subclases y 1 dote.');
    expect(book()).toContain('Open Game License 1.0a');

    await web.press('Añadirlo');
    expect(web.sent('PUT /catalogue/books/toh')).toHaveLength(1);
    expect(book()).toContain('Trayéndolo, 0 de 77');

    await vi.waitFor(() => expect(book()).toContain('En tu catálogo'), { timeout: 4_000 });
    await web.press('Quitar Tome of Tides');
    expect(web.sent('DELETE /catalogue/books/toh')).toHaveLength(1);
    expect(book()).toContain('Añadirlo');
  });

  it('are only the ones that are used, for a player', async () => {
    const web = await desk('/fuentes', 'jon');

    expect(wordsOf(web.find('app-open-books'))).toContain('Tu DM no usa ninguno.');
    expect(web.has('Añadirlo')).toBe(false);
  });
});

it('a session tells what the dice have done to each one', async () => {
  const web = await openIn('/pagina/four', {
    me: 'jon',
    prepare: (story) => {
      story.add('SESSION', 'four', 'Sesión 4', {
        readers: { everybody: true, players: [] },
      });
      story.party.evenings = [
        { account: 'jon', rolls: 9, twenties: 1, ones: 0, average: 11.25 },
        { account: 'lucia', rolls: 1, twenties: 0, ones: 1, average: 1 },
      ];
    },
  });

  const [first, second] = web.all('app-evening li').map(wordsOf);
  expect(first).toBe('J Jon 9 tiradas de d20 1 veinte 0 unos 11,3 de media');
  expect(second).toContain('una tirada de d20 0 veintes 1 uno');
});
