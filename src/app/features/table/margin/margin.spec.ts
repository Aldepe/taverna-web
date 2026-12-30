import { entryOf } from '../../../../testing/pretend-catalogue';
import { forOthers, PretendCombat } from '../../../../testing/pretend-combat';
import { creatureOf } from '../../../../testing/pretend-encounters';
import { open, PretendServer } from '../../../../testing/pretend-server';
import { everybody, piece, PretendStory } from '../../../../testing/pretend-story';
import { pretendToken } from '../../../../testing/pretend-token';
import { CombatCommand, CombatView, TokenView } from '../../../core/api/models';

const here = '/api/v1/campaigns/7';
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
];

const monster = (id: string, name: string, x: number): TokenView => {
  const entry = entryOf(name);
  return {
    ...pretendToken(id, name, { x, y: 250 }),
    creature: creatureOf(id, name, entry.id, entry.monster!),
  };
};

const onTheMap = () => [
  pretendToken('aldric', 'Sir Aldric', { x: 150, y: 250, owner: 'jon', points: 38, most: 44 }),
  monster('aboleth', 'Aboleth', 500),
  monster('merrow', 'Merrow', 900),
];

/** Aldric first, then the aboleth and the merrow. It is the turn of the aboleth. */
const fighting = (): CombatView => ({
  ...{ round: 1, playing: 'aboleth' },
  fighters: [
    { token: 'aldric', initiative: 20 },
    { token: 'aboleth', initiative: 16 },
    { token: 'merrow', initiative: 9 },
  ],
});

/** Without a graphics card, as here, everything works except the map itself. */
async function sit({
  me = 'nerea',
  tokens: some = onTheMap(),
  combat,
  prepare = () => 0,
}: {
  me?: string;
  tokens?: TokenView[];
  combat?: CombatView;
  prepare?: (story: PretendStory) => void;
} = {}) {
  const dm = me === 'nerea';
  const story = new PretendStory(me, dm);
  prepare(story);
  const seen = (token: TokenView) => (dm || token.creature.owner === me ? token : forOthers(token));
  const tokens = new Map(some.map((token) => [token.id, token]));
  const pretend = new PretendCombat(tokens);
  pretend.combat = combat;
  const account = { id: me, email: 'one@example.com', name: me };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', members: [] })
    .on(`GET ${here}/table`, {
      ...{ map: 'coast', playersDraw: false, dm, stamp: 10 },
      healthShown: { enemies: 'WORD', companions: 'WORD' },
    })
    .on(`GET ${here}/maps`, [
      { id: 'coast', name: 'La costa', image: 'i' },
      { id: 'cave', name: 'La cueva', image: 'c' },
    ])
    .on(`GET ${here}/characters`, [])
    .on(`GET ${here}/token-images`, [])
    .on(`GET ${here}/maps/coast`, () => ({
      ...{ id: 'coast', name: 'La costa', image: 'i', width: 2400, height: 1500, version: 0 },
      grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
      ...{ tokens: [...tokens.values()].map(seen), combat: pretend.combat, drawings: [] },
      stamp: 10,
    }))
    .tells('7', story);
  const web = await open(server, '/campanas/7/mesa');
  const { live } = server;
  let stamp = 10;
  const says = (message: object) =>
    live.says({ map: 'coast', stamp: ++stamp, by: 'nerea', ...message });
  const happens = (command: CombatCommand) => {
    for (const news of pretend.obey(command)) {
      says({ ...news, ...(news.type === 'TOKEN' && { token: seen(news.token) }) });
    }
  };
  story.encounters.arrive = (_map, newcomers) => {
    for (const token of newcomers) {
      tokens.set(token.id, token);
      says({ type: 'TOKEN', token: seen(token) });
    }
  };
  live.judge = (command, destination) => {
    queueMicrotask(() => {
      if (destination.endsWith('/combat')) {
        happens(command as unknown as CombatCommand);
      } else if (command.type === 'REMOVE_TOKEN') {
        tokens.delete(command['token'] as string);
        says({ type: 'TOKEN_GONE', token: command['token'] });
      } else if (command.type === 'HIDE_TOKEN') {
        const { token: id, hidden } = command as unknown as { token: string; hidden: boolean };
        const before = tokens.get(id)!;
        tokens.set(id, { ...before, hidden, version: before.version + 1 });
        says({ type: 'TOKEN', token: seen(tokens.get(id)!) });
      }
    });
    return undefined;
  };
  await vi.waitFor(() => expect(web.has('Mover')).toBe(true));
  live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  const all = (what: string) => [...web.page.querySelectorAll<HTMLElement>(what)];
  return {
    ...{ ...web, server, story, pretend, tokens, find, all },
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    asked: (type: string) => live.commands.filter((command) => command.type === type),
    sheet: () => find('app-fighting h2')?.textContent,
    async click(what: string) {
      find(what).click();
      await web.settle();
    },
    async margin(part: string) {
      if (!find('app-margin')) {
        await web.press(dm ? 'Margen' : 'Consultar las reglas');
      }
      if (dm) {
        all('app-margin .parts button')
          .find((each) => each.textContent.trim() === part)!
          .click();
        await web.settle();
      }
    },
    async look(words: string) {
      const box = find<HTMLInputElement>('app-look-up input[type=search]');
      box.value = words;
      box.dispatchEvent(new Event('input'));
      await new Promise((done) => setTimeout(done, 200));
      await web.settle();
    },
    async key(on: string, key: string) {
      find(on).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await web.settle();
    },
  };
}

beforeEach(() => localStorage.clear());

describe('the sheet in the margin', () => {
  it('is the one of whoever plays, and changes with the turn', async () => {
    const web = await sit({ combat: fighting() });
    await web.margin('Ficha');
    expect(web.sheet()).toBe('Aboleth');
    expect(web.find('app-fighting').textContent).toContain('Consumir recuerdos');

    await web.key('app-toolbar button', 't');
    expect(web.sheet()).toBe('Merrow');

    // Somebody who has no sheet plays, so the last one stays.
    await web.key('app-toolbar button', 't');
    expect(web.pretend.combat!.playing).toBe('aldric');
    expect(web.sheet()).toBe('Merrow');
  });

  it('can be the one of somebody else, until the turn passes', async () => {
    const web = await sit({ combat: fighting() });
    await web.margin('Ficha');

    await web.press('Merrow');
    expect(web.sheet()).toBe('Merrow');

    await web.key('app-toolbar button', 't');
    await web.key('app-toolbar button', 't');
    await web.key('app-toolbar button', 't');
    expect(web.sheet()).toBe('Aboleth');
  });

  it('has what is needed in a hurry in big letters', async () => {
    const web = await sit({ combat: fighting() });
    await web.margin('Ficha');
    const chips = web
      .all('app-fighting .chips')
      .map((some) =>
        [...some.children].map((each) => each.textContent.replace(/\s+/g, ' ').trim()),
      );

    expect(chips[0]).toEqual(['+9', '12 2d6 + 5 contundente', '4,5 m']);
    expect(chips[1]).toEqual(['CD 16 Int', '10 3d6 psíquico']);
  });

  it('counts what can only be done a few times, and it can be undone', async () => {
    const web = await sit({ combat: fighting() });
    await web.margin('Ficha');

    await web.press('Dominar la mente, uso 1 de 2');
    await web.press('Acciones legendarias, uso 1 de 3');

    const used = () =>
      web.tokens.get('aboleth')!.creature.sheet!.secrets!.nature!.powers.map((it) => it.used);
    expect(used().filter(Boolean)).toEqual([1, 1]);
    expect(web.asked('USE_POWER')).toMatchObject([{ token: 'aboleth', used: 1 }, { used: 1 }]);

    await web.press('Dominar la mente, uso 1 de 2');
    expect(used().filter(Boolean)).toEqual([1]);
    await web.press('Deshacer');
    expect(used().filter(Boolean)).toEqual([1, 1]);
  });

  it('counts the spells of the day, each one on its own', async () => {
    const web = await sit({ tokens: [monster('mage', 'Mago', 500)] });
    await web.margin('Ficha');

    await web.press('volar, uso 1 de 1');

    const { powers } = web.tokens.get('mage')!.creature.sheet!.secrets!.nature!;
    expect(powers.filter(({ used }) => used).map(({ name }) => name)).toEqual(['volar']);
    expect(web.has('invisibilidad, uso 2 de 2')).toBe(true);
  });

  it('is where the blows are written down', async () => {
    const web = await sit({ combat: fighting() });
    await web.margin('Ficha');
    const box = web.find<HTMLInputElement>('app-fighting app-strike input');
    box.value = '32';
    box.dispatchEvent(new Event('input'));
    await web.settle();

    await web.click('app-fighting .hurt');

    expect(web.find('app-fighting .life').textContent).toContain('118 de 150');
  });

  it('says so when its monster is not in the bestiary any more', async () => {
    const gone = monster('gone', 'Merrow', 500);
    gone.creature.sheet!.secrets!.nature!.monster = 'nobody';
    const web = await sit({ tokens: [gone] });
    await web.margin('Ficha');

    expect(web.sheet()).toBe('Merrow');
    expect(web.find('app-fighting').textContent).toContain('conserva sus números');
  });

  it('opens and closes with the same key', async () => {
    const web = await sit();

    await web.key('app-toolbar button', 'g');
    expect(web.find('app-margin')).not.toBeNull();

    await web.key('app-margin button', 'g');
    expect(web.find('app-margin')).toBeNull();
  });
});

describe('looking something up at the table', () => {
  it('is all that the players have, and they do not find the monsters', async () => {
    const web = await sit({ me: 'jon' });
    await web.margin('');

    expect(web.all('app-look-up .shelves button').map((it) => it.title)).toEqual([
      ...['Conjuros', 'Equipo y objetos', 'Reglas'],
    ]);
    await web.look('volar');
    await web.click('app-look-up .rows button');
    expect(web.find('app-look-up app-entry-sheet h2').textContent).toBe('Volar');
    expect(web.has('Enseñar')).toBe(false);
    expect(web.address()).toBe('/campanas/7/mesa');
  });

  it('goes from one thing to another without leaving the map, and back', async () => {
    const web = await sit();
    await web.margin('Consultar');
    await web.look('mago');
    await web.click('app-look-up .rows button');
    const word = () =>
      web.all('app-look-up .word').find((each) => each.textContent === 'bola de fuego');
    await vi.waitFor(() => expect(word()).toBeDefined());

    word()!.click();
    await web.settle();
    expect(web.find('app-look-up h2').textContent).toBe('Bola de fuego');
    expect(web.address()).toBe('/campanas/7/mesa');

    await web.press('Volver');
    expect(web.find('app-look-up h2').textContent).toBe('Mago');
    await web.press('Volver');
    expect(web.find<HTMLInputElement>('app-look-up input[type=search]').value).toBe('mago');
  });

  it('puts a monster on the map, and it can be undone', async () => {
    const web = await sit({ tokens: [] });
    await web.margin('Consultar');
    await web.look('dragon');
    await web.click('app-look-up .rows button');

    await web.press('Poner en el mapa');

    const [dragon] = [...web.tokens.values()];
    expect(dragon).toMatchObject({ x: 1250, y: 750, creature: { name: 'Dragón rojo adulto' } });
    expect(web.sent('POST /maps/coast/arrivals')).toMatchObject([{ kind: 'MONSTER' }]);

    await web.press('Deshacer');
    expect(web.tokens.size).toBe(0);
  });
});

describe('an encounter at the table', () => {
  const ambush = (story: PretendStory) => {
    story.add('ENCOUNTER', 'fight', 'Lo que sube', { status: 'READY', map: 'coast' });
    story.encounters.with('fight', 'Guerrero sahuagin', 3, { spots: [{ x: 150, y: 150 }] });
  };

  it('comes out to where they were waiting, and only the DM sees them', async () => {
    const web = await sit({ tokens: [], prepare: ambush });

    await web.press('Fichas');
    await web.press('Sacar un encuentro');
    await web.click('app-bring-encounter .choice');
    await web.press('Sacarlos al mapa');

    const all = [...web.tokens.values()];
    expect(all.map(({ creature }) => creature.name)).toEqual([
      ...['Guerrero sahuagin 1', 'Guerrero sahuagin 2', 'Guerrero sahuagin 3'],
    ]);
    expect(all.every(({ hidden }) => hidden)).toBe(true);
    // The first one had a place, and the others go where there is room.
    expect(all.map(({ x, y }) => [x, y])).toEqual([
      [150, 150],
      [1250, 750],
      [1150, 650],
    ]);
    expect(web.find('app-frieze')).toBeNull();

    // When they jump out, nobody has to go one by one.
    await web.press('Combate');
    await web.press('Que se vean las 3 ocultas');
    expect([...web.tokens.values()].some(({ hidden }) => hidden)).toBe(false);
    expect(web.has('Que se vean las 3 ocultas')).toBe(false);
  });

  it('does not put anybody where another one is going to be', async () => {
    const web = await sit({
      tokens: [],
      prepare: (story) => {
        story.add('ENCOUNTER', 'fight', 'Lo que sube', { map: 'coast' });
        // The merrow has no place, and the guards wait just in the middle.
        story.encounters.with('fight', 'Merrow').with('fight', 'Guerrero sahuagin', 2, {
          spots: [
            { x: 1150, y: 750 },
            { x: 1250, y: 750 },
          ],
        });
      },
    });
    await web.press('Fichas');
    await web.press('Sacar un encuentro');
    await web.click('app-bring-encounter .choice');
    await web.press('Sacarlos al mapa');

    const all = [...web.tokens.values()];
    const merrow = all.find(({ creature }) => creature.name === 'Merrow')!;
    for (const { x, y } of all.filter((each) => each !== merrow)) {
      expect(Math.max(Math.abs(x - merrow.x), Math.abs(y - merrow.y))).toBeGreaterThanOrEqual(150);
    }
  });

  it('can begin the combat with everybody who is there', async () => {
    const web = await sit({ prepare: ambush });
    await web.press('Fichas');
    await web.press('Sacar un encuentro');
    await web.click('app-bring-encounter .choice');

    await web.click('app-bring-encounter .check:nth-of-type(2) input');
    await web.press('Sacarlos al mapa');

    expect(web.pretend.combat!.fighters).toHaveLength(6);
    expect(web.find('app-frieze')).not.toBeNull();
    expect(web.find('app-fighting')).not.toBeNull();
  });

  it('says that they are already there', async () => {
    const web = await sit({ tokens: [], prepare: ambush });
    for (let i = 0; i < 2; i++) {
      await web.press('Fichas');
      await web.press('Sacar un encuentro');
      await web.click('app-bring-encounter .choice');
      if (!i) {
        expect(web.find('app-bring-encounter .warning')).toBeNull();
        await web.press('Sacarlos al mapa');
      }
    }

    expect(web.find('app-bring-encounter .warning').textContent).toContain('Ya salieron a la mesa');
  });

  it('is in the script of its scene, and so is whoever may fight', async () => {
    const web = await sit({
      tokens: [],
      prepare: (story) => {
        ambush(story);
        story
          .add('PERSON', 'elvira', 'Elvira', { entry: entryOf('Merrow').id })
          .add('SCENE', 'door', 'La puerta', {
            pieces: [
              piece('LINK', 'who', { link: 'elvira' }),
              piece('LINK', 'them', { link: 'fight' }),
            ],
          });
      },
    });
    await web.margin('Guion');

    await web.press('Ponerlo en el mapa');
    expect([...web.tokens.values()][0].creature.name).toBe('Elvira');

    // Nobody can show an encounter to the players.
    expect(web.has('Mostrar: Lo que sube')).toBe(false);
    await web.press('Sacarlo al mapa');
    expect(web.find('app-bring-encounter h3').textContent).toBe('Lo que sube');
  });
});

describe('what the players are shown of the catalogue', () => {
  it('is all of a spell, and of a monster only what it looks like', async () => {
    const web = await sit({ me: 'jon' });
    const { story } = web;
    const show = async (name: string) => {
      const entry = entryOf(name).id;
      const [body, query] = [
        { page: `about-${name}`, entry, readers: everybody },
        new URLSearchParams(),
      ];
      story.answer('POST /shown-entries', body, query);
      await new Promise((done) => setTimeout(done, 400));
      await web.settle();
    };

    await show('Volar');
    expect(web.find('app-held app-entry-sheet').textContent).toContain('Transmutación de nivel 3');
    await web.press('Dejarlo');

    await show('Merrow');
    expect(web.find('app-held h2').textContent).toBe('Merrow');
    expect(web.find('app-held .drawing')).not.toBeNull();
    expect(web.find('app-held').textContent).not.toMatch(/\d/);
    await web.press('Dejarlo');

    // The same spell can come out every evening.
    await show('Volar');
    expect(web.find('app-held h2').textContent).toBe('Volar');
  });
});
