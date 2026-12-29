import { CombatCommand, CombatView, TokenView } from '../../../core/api/models';
import { PretendCombat, forOthers } from '../../../../testing/pretend-combat';
import { open, PretendServer } from '../../../../testing/pretend-server';
import { pretendToken } from '../../../../testing/pretend-token';

const nerea = { id: 'nerea', email: 'nerea@example.com', name: 'Nerea' };
const jon = { id: 'jon', email: 'jon@example.com', name: 'Jon' };
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
];
const here = '/api/v1/campaigns/7';

const everybody = () => [
  pretendToken('aldric', 'Sir Aldric', { x: 150, y: 250, owner: 'jon', points: 38, most: 44 }),
  pretendToken('goblin', 'Trasgo 1', { x: 450, y: 250, points: 7, bonus: 2 }),
  pretendToken('ogre', 'Ogro', { x: 750, y: 250, points: 59, bonus: -1 }),
];

/** Aldric with 16, the goblin with 12 and the ogre with 9. It is the turn of the goblin. */
const fighting = (): CombatView => ({
  ...{ round: 2, playing: 'goblin' },
  fighters: [
    { token: 'aldric', initiative: 16 },
    { token: 'goblin', initiative: 12 },
    { token: 'ogre', initiative: 9 },
  ],
});

/** Without a graphics card, as here, everything works except the map itself. */
async function sit({ as = nerea, combat }: { as?: typeof nerea; combat?: CombatView } = {}) {
  const dm = as === nerea;
  const seen = (token: TokenView) =>
    dm || token.creature.owner === as.id ? token : forOthers(token);
  const tokens = new Map(everybody().map((token) => [token.id, token]));
  const pretend = new PretendCombat(tokens);
  pretend.combat = combat;
  const server = new PretendServer()
    .on('GET /api/v1/session', { account: as, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', members: [], role: 'DM' })
    .on(`GET ${here}/table`, {
      ...{ map: 'coast', playersDraw: false, dm, stamp: 10 },
      healthShown: { enemies: 'WORD', companions: 'WORD' },
    })
    .on(`GET ${here}/maps`, [])
    .on(`GET ${here}/characters`, [])
    .on(`GET ${here}/token-images`, [])
    .on(`GET ${here}/maps/coast`, () => ({
      ...{ id: 'coast', name: 'La costa', image: 'i', width: 2400, height: 1500, version: 0 },
      grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
      ...{ tokens: [...tokens.values()].map(seen), combat: pretend.combat, drawings: [] },
      stamp: 10,
    }));
  const web = await open(server, '/campanas/7/mesa');
  const { live } = server;
  let stamp = 10;
  const happens = (command: CombatCommand, by = 'nerea') => {
    stamp++;
    for (const news of pretend.obey(command)) {
      const token = news.type === 'TOKEN' ? { token: seen(news.token) } : {};
      live.says({ map: 'coast', stamp, by, ...news, ...token });
    }
  };
  live.judge = (command, destination) => {
    if (destination.endsWith('/combat')) {
      queueMicrotask(() => happens(command as unknown as CombatCommand));
    }
    return undefined;
  };
  await vi.waitFor(() => expect(web.has('Mover')).toBe(true));
  live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  const texts = (what: string) =>
    [...web.page.querySelectorAll(what)].map((each) =>
      each.textContent.replace(/\s+/g, ' ').trim(),
    );
  return {
    ...{ ...web, server, live, pretend, find, texts },
    arches: () =>
      [...web.page.querySelectorAll('app-arch button')].map((each) =>
        [...each.querySelectorAll('.name, .spoken')]
          .map(({ textContent }) => textContent.replace(/\s+/g, ' ').trim())
          .join(''),
      ),
    async others(command: CombatCommand) {
      happens(command);
      await web.settle();
    },
    async arch(token: string) {
      find(`#arch-${token} button`).click();
      await web.settle();
    },
    async type(field: string, text: string, event = 'input') {
      const box = find<HTMLInputElement>(field);
      box.value = text;
      box.dispatchEvent(new Event(event));
      await web.settle();
    },
    async key(on: string, key: string) {
      find(on).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await web.settle();
    },
  };
}

describe('a combat', () => {
  it('begins with whoever the DM says, and the header becomes the frieze', async () => {
    const web = await sit();
    web.pretend.dice.push(15, 8);
    await web.press('Combate');
    expect(web.texts('app-combat-panel .who .name')).toEqual(['Ogro', 'Sir Aldric', 'Trasgo 1']);

    await web.press('Tirar iniciativa');

    expect(web.live.commands).toEqual([
      { type: 'JOIN_COMBAT', tokens: ['ogre', 'aldric', 'goblin'] },
    ]);
    expect(web.find('.logo')).toBeNull();
    expect(web.arches()).toEqual([
      'Ogro, iniciativa 14, 59 de 59',
      'Trasgo 1, iniciativa 10, 7 de 7',
      'Sir Aldric, sin iniciativa todavía, 38 de 44',
    ]);
    expect(web.texts('.round')).toEqual(['Iniciativa']);
    expect(web.find('app-combat-panel')).toBeNull();
  });

  it('goes from one to the next, and says which turn is over', async () => {
    const web = await sit({ combat: fighting() });
    expect(web.texts('.round')).toEqual(['Asalto 2']);

    await web.press('Siguiente');
    expect(web.live.commands.at(-1)).toEqual({ type: 'NEXT_TURN', token: 'goblin', round: 2 });
    expect(web.arches()[2]).toBe('Ogro, le toca, iniciativa 9, 59 de 59');
    expect(web.texts('app-frieze > .spoken')).toEqual(['Asalto 2. Le toca a Ogro.']);

    await web.press('Siguiente');
    expect(web.texts('.round')).toEqual(['Asalto 3']);
    await web.press('Volver al turno anterior');
    expect(web.live.commands.at(-1)).toEqual({ type: 'PREVIOUS_TURN', token: 'aldric', round: 3 });
    await web.key('app-board .surface', 't');
    expect(web.texts('.round')).toEqual(['Asalto 3']);
  });

  it('cannot begin until somebody has an initiative', async () => {
    const web = await sit({ combat: { round: 0, fighters: [{ token: 'aldric' }] } });
    expect(web.find<HTMLButtonElement>('.next').disabled).toBe(true);

    await web.others({ type: 'WRITE_INITIATIVE', token: 'aldric', value: 12 });
    expect(web.find<HTMLButtonElement>('.next').disabled).toBe(false);
  });

  it('is gone through with the arrows, and only one arch is on the way of the tabulator', async () => {
    const web = await sit({ combat: fighting() });
    const reachable = () =>
      [...web.page.querySelectorAll<HTMLElement>('app-arch button[tabindex="0"]')].map(
        (each) => each.closest('li')!.id,
      );
    expect(reachable()).toEqual(['arch-goblin']);

    web.find('#arch-goblin button').focus();
    await web.key('#arch-goblin button', 'ArrowRight');
    expect(document.activeElement).toBe(web.find('#arch-ogre button'));
    expect(reachable()).toEqual(['arch-ogre']);
    await web.key('#arch-ogre button', 'ArrowRight');
    expect(document.activeElement).toBe(web.find('#arch-ogre button'));
    await web.key('#arch-ogre button', 'Home');
    expect(reachable()).toEqual(['arch-aldric']);
  });

  it('does not touch the token that is chosen with the keys of the map', async () => {
    const web = await sit({ combat: fighting() });
    web.find('button.token').focus();
    await web.settle();
    expect(web.find<HTMLInputElement>('app-creature-sheet .name').value).toBe('Sir Aldric');

    for (const key of ['Delete', 'r', 'ArrowRight', 'End', 'ArrowRight']) {
      await web.key('#arch-ogre button', key);
    }

    expect(web.live.commands).toEqual([]);
  });

  it('lets somebody go, and they come back with their place when it is undone', async () => {
    const web = await sit({ combat: fighting() });
    await web.arch('ogre');
    await web.press('Sacar del combate');
    expect(web.arches()).toHaveLength(2);
    expect(web.find('app-quick-sheet')).toBeNull();

    await web.press('Deshacer');

    expect(web.live.commands).toEqual([
      { type: 'LEAVE_COMBAT', token: 'ogre' },
      { type: 'JOIN_COMBAT', tokens: ['ogre'] },
      { type: 'WRITE_INITIATIVE', token: 'ogre', value: 9 },
    ]);
    expect(web.arches()[2]).toBe('Ogro, iniciativa 9, 59 de 59');
  });

  it('ends only after saying yes', async () => {
    const web = await sit({ combat: fighting() });

    await web.press('Terminar');
    expect(web.live.commands).toEqual([]);
    await web.press('Terminarlo');

    expect(web.live.commands).toEqual([{ type: 'END_COMBAT' }]);
    expect(web.find('app-frieze')).toBeNull();
    expect(web.text()).toContain('Taverna');
  });
});

describe('the quick sheet', () => {
  it('hurts with a number and Enter, and it can be undone', async () => {
    const web = await sit({ combat: fighting() });
    await web.arch('ogre');
    await web.type('app-quick-sheet app-strike input', '1x2');
    await web.key('app-quick-sheet app-strike input', 'Enter');

    const [strike] = web.live.commands;
    expect(strike).toMatchObject({ type: 'STRIKE', kind: 'HURT', amount: 12 });
    expect(web.texts('app-quick-sheet .health')).toEqual(['47 de 59']);
    expect(web.arches()[2]).toBe('Ogro, iniciativa 9, 47 de 59');

    await web.press('Deshacer');
    const [{ blow }] = strike['targets'] as { blow: string }[];
    expect(web.live.commands.at(-1)).toEqual({ type: 'UNDO_BLOWS', blows: [blow] });
    expect(web.texts('app-quick-sheet .health')).toEqual(['59 de 59']);
  });

  it('puts a state, says what it does and for how long', async () => {
    const web = await sit({ combat: fighting() });
    await web.arch('ogre');

    await web.press('Envenenado');
    expect(web.live.commands.at(-1)).toMatchObject({ type: 'PUT_STATE', condition: 'POISONED' });
    expect(web.text()).toContain('Desventaja en los ataques y en las pruebas de característica.');
    await web.press('3 asaltos');
    expect(web.live.commands.at(-1)).toMatchObject({ condition: 'POISONED', rounds: 3 });
    expect(web.arches()[2]).toBe('Ogro, iniciativa 9, 59 de 59, Envenenado');

    await web.press('Envenenado');
    expect(web.live.commands.at(-1)).toMatchObject({ type: 'TAKE_STATE_AWAY' });
    expect(web.arches()[2]).toBe('Ogro, iniciativa 9, 59 de 59');
  });

  it('lets the DM correct the order', async () => {
    const web = await sit({ combat: fighting() });
    await web.arch('ogre');
    await web.type('app-quick-sheet .plain', '12', 'change');
    expect(web.live.commands.at(-1)).toEqual({
      ...{ type: 'WRITE_INITIATIVE', token: 'ogre', value: 12 },
    });

    await web.press('Que juegue antes que Trasgo 1');
    expect(web.live.commands.at(-1)).toEqual({
      ...{ type: 'PLAY_BEFORE', token: 'ogre', other: 'goblin' },
    });
    expect(web.arches().map((each) => each.split(',')[0])).toEqual([
      ...['Sir Aldric', 'Ogro', 'Trasgo 1'],
    ]);

    // What is not a number changes nothing.
    const before = web.live.commands.length;
    await web.type('app-quick-sheet .plain', 'mucho', 'change');
    expect(web.find<HTMLInputElement>('app-quick-sheet .plain').value).toBe('12');
    expect(web.live.commands).toHaveLength(before);
  });

  it('closes with Escape, and the focus goes back to its arch', async () => {
    const web = await sit({ combat: fighting() });
    await web.arch('ogre');
    await web.key('app-quick-sheet input', 'Escape');

    expect(web.find('app-quick-sheet')).toBeNull();
    expect(document.activeElement).toBe(web.find('#arch-ogre button'));
  });
});

describe('a blow for several', () => {
  it('takes all from some and half from others, at once', async () => {
    const web = await sit({ combat: fighting() });
    await web.press('Daño a varios');
    await web.arch('goblin');
    await web.arch('ogre');
    await web.arch('ogre');
    await web.arch('aldric');
    await web.arch('aldric');
    await web.arch('aldric');
    expect(web.text()).toContain('2 elegidos, 1 con la mitad.');

    await web.type('app-several-panel app-strike input', '9');
    await web.press('Daño');

    expect(web.live.commands).toMatchObject([
      {
        ...{ type: 'STRIKE', kind: 'HURT', amount: 9 },
        targets: [
          { token: 'goblin', half: false },
          { token: 'ogre', half: true },
        ],
      },
    ]);
    expect(web.arches().slice(1)).toEqual([
      'Trasgo 1, le toca, iniciativa 12, Caído',
      'Ogro, iniciativa 9, 55 de 59',
    ]);
    expect(web.find('app-several-panel')).toBeNull();
  });
});

describe('a player in a combat', () => {
  const waiting = (): CombatView => ({
    round: 0,
    fighters: [{ token: 'goblin', initiative: 12 }, { token: 'aldric' }],
  });

  it('says what they have rolled, or asks for it to be rolled', async () => {
    const web = await sit({ as: jon, combat: waiting() });
    expect(web.text()).toContain('¿Qué iniciativa saca Sir Aldric?');
    expect(web.has('Primer asalto')).toBe(false);

    web.find<HTMLInputElement>('#initiative').value = '17';
    await web.press('Apuntar');

    expect(web.live.commands).toEqual([{ type: 'WRITE_INITIATIVE', token: 'aldric', value: 17 }]);
    expect(web.find('app-initiative')).toBeNull();
  });

  it('is told when it is their turn, and can end it', async () => {
    const web = await sit({ as: jon, combat: { ...fighting(), playing: 'ogre' } });
    expect(document.title).toBe('La costa · Taverna');
    expect(web.has('Terminar turno')).toBe(false);

    await web.others({ type: 'NEXT_TURN', token: 'ogre', round: 2 });

    expect(document.title).toBe('● Te toca · La costa · Taverna');
    expect(web.texts('app-your-turn')).toEqual(['Te toca, Sir Aldric']);
    await web.press('Terminar turno');
    expect(web.live.commands).toEqual([{ type: 'NEXT_TURN', token: 'aldric', round: 3 }]);
    expect(document.title).toBe('La costa · Taverna');
  });

  it('can end it again if the DM gives it back', async () => {
    const web = await sit({ as: jon, combat: { ...fighting(), playing: 'aldric' } });
    await web.press('Terminar turno');
    expect(web.has('Terminar turno')).toBe(false);

    await web.others({ type: 'PREVIOUS_TURN', token: 'goblin', round: 2 });
    expect(web.has('Terminar turno')).toBe(true);
  });

  it('does not find out that somebody hidden plays after them', async () => {
    const web = await sit({ as: jon, combat: { ...fighting(), playing: 'aldric' } });
    // The server passes the turn, and it says nothing about it.
    web.live.judge = () => undefined;

    await web.press('Terminar turno');

    expect(web.has('Terminar turno')).toBe(false);
    expect(document.title).toBe('La costa · Taverna');
    expect(web.arches()[0]).toContain('le toca');
  });

  it('sees how the others are with a word, and what is theirs with numbers', async () => {
    const web = await sit({ as: jon, combat: fighting() });
    expect(web.arches()).toEqual([
      'Sir Aldric, iniciativa 16, 38 de 44',
      'Trasgo 1, le toca, iniciativa 12, Ileso',
      'Ogro, iniciativa 9, Ileso',
    ]);

    await web.arch('ogre');
    expect(web.find('app-quick-sheet')).toBeNull();
    expect(web.texts('app-creature-sheet .health')).toEqual(['Ileso']);
    expect(web.find('app-creature-sheet input')).toBeNull();
    await web.arch('aldric');
    expect(web.find('app-quick-sheet')).not.toBeNull();
    expect(web.has('Sacar del combate')).toBe(false);
  });
});
