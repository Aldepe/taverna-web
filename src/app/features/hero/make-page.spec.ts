import { openIn, wordsOf } from '../../../testing/campaign';
import { EntryView, WriteHeroRequest } from '../../core/api/models';

/** As much of them as the steps need. The real ones are in the server. */
const entry = (kind: EntryView['kind'], id: string, name: string, more: object): EntryView =>
  ({
    ...{ id, kind, name, english: '', ...more },
    published: { source: 'SRD', language: 'SPANISH', ruleset: '2024', version: '5.2.1' },
  }) as unknown as EntryView;
const emblem = { drawing: 'winged-sword', enamel: 'GOLD' };
const training = { armor: [], weapons: [], tools: '', equipment: '', kits: [] };

const OPTIONS: EntryView[] = [
  entry('CLASS', 'paladin', 'Paladín', {
    heroClass: {
      ...{ ...training, emblem, die: 10, likes: 'Defensa', complexity: 'Media', features: [] },
      ...{ primary: ['STRENGTH'], saves: ['WISDOM', 'CHARISMA'], subclassLevels: [3], columns: {} },
      ...{ skills: { count: 2, from: [] }, scores: [15, 10, 13, 8, 12, 14] },
      multiclass: { armor: [], weapons: [], skills: 0, tools: '', text: '' },
    },
  }),
  entry('SPECIES', 'human', 'Humano', {
    species: {
      ...{ emblem, creatureType: 'Humanoide', size: 'Mediano', sizes: ['MEDIUM'], speed: 9 },
      features: [],
    },
  }),
  entry('BACKGROUND', 'soldier', 'Soldado', {
    background: {
      ...{ ...training, emblem, skills: ['ATHLETICS'], features: [] },
      abilities: ['STRENGTH', 'DEXTERITY', 'CONSTITUTION'],
    },
  }),
];

const make = () =>
  openIn('/personaje-nuevo', {
    prepare: ({ catalogue, party }) => {
      catalogue.entries.push(...OPTIONS);
      party.level = 3;
    },
  });

beforeEach(() => localStorage.clear());

describe('a new character', () => {
  it('is made with a question at a time, and begins with the level of the group', async () => {
    const web = await make();
    expect(web.find('h1').textContent).toContain('¿Qué clase');

    await web.press('Paladín');
    await web.press('Elegir paladín');
    await web.press('Humano');
    await web.press('Es humano');
    await web.press('Soldado');
    await web.press('Era soldado');
    expect(web.find('h1').textContent).toContain('¿Qué se le da bien?');

    await web.click(web.all('nav button').at(-1)!);
    await web.fill('Su nombre', 'Sir Aldric');
    await web.press('Terminar');

    const [id] = [...web.party.heroes.keys()];
    const [written] = web.sent(`PUT /heroes/${id}`) as WriteHeroRequest[];
    expect(written).toMatchObject({ name: 'Sir Aldric', version: 0 });
    expect(written.build.levels).toEqual(Array(3).fill({ class: 'paladin' }));
    expect(written.build.species).toBe('human');
    expect(written.build.scores).toMatchObject({ STRENGTH: 15, CHARISMA: 14 });
    expect(web.address()).toBe(`/campanas/7/personaje/${id}`);
  });

  it('is asked to the server, which knows the numbers', async () => {
    const web = await make();
    await web.press('Paladín');
    await web.press('Elegir paladín');

    await vi.waitFor(() => expect(web.sent('POST /heroes/reckonings')).not.toHaveLength(0));
    await web.settle();

    // The pretend server always says the numbers of Sir Aldric.
    expect(wordsOf(web.find('app-forming'))).toContain('19 CA');
  });

  it('can be somebody who was already at the table, and nobody is there twice', async () => {
    const at = { size: 1, fallen: false, states: [] };
    const web = await openIn('/personaje-nuevo', {
      prepare: ({ catalogue, party }) => {
        catalogue.entries.push(...OPTIONS);
        party.characters.set('old', { id: 'old', name: 'Tomás', owner: 'jon', ...at });
        party.characters.set('hers', { id: 'hers', name: 'Elvira', owner: 'lucia', ...at });
      },
    });
    await web.press('Paladín');
    await web.press('Elegir paladín');
    await web.click(web.all('nav button').at(-1)!);
    expect(web.all('.same button')).toHaveLength(1);

    await web.click('.same button');
    await web.press('Terminar');

    expect(web.sent('PUT /heroes/old')).toMatchObject([{ name: 'Tomás', version: 0 }]);
    expect([...web.party.heroes.keys()]).toEqual(['old']);
  });

  it('is still there when somebody leaves it half done', async () => {
    const first = await make();
    await first.press('Paladín');
    await first.press('Elegir paladín');
    await first.settle();

    expect(Object.keys(localStorage).some((key) => key.startsWith('hero-'))).toBe(true);
  });
});
