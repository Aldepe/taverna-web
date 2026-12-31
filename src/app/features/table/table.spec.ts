import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { DrawingView, MapResponse, TableCommand, TokenView, WallView } from '../../core/api/models';
import { Live } from '../../core/live/live';
import { Session } from '../../core/session/session';
import { PretendFog } from '../../../testing/pretend-fog';
import { PretendServer, refuses } from '../../../testing/pretend-server';
import { pretendToken } from '../../../testing/pretend-token';
import { Area } from '../../shared/geometry/area';
import { Creatures } from './creature/creatures';
import { openFor } from './fog';
import { Table } from './table';

const nerea = { id: 'nerea', email: 'nerea@example.com', name: 'Nerea' };
const jon = { id: 'jon', email: 'jon@example.com', name: 'Jon' };

const aldric = pretendToken('aldric', 'Sir Aldric', { x: 150, y: 250, owner: 'jon', points: 44 });
const goblin = pretendToken('goblin', 'Trasgo', { x: 150, y: 250, points: 7 });
const line: DrawingView = {
  ...{ id: 'line', author: 'jon', kind: 'LINE', points: [1, 2, 3, 4] },
  ...{ colour: 'RED', thickness: 'MEDIUM', filled: false, hidden: false },
};
const coast: MapResponse = {
  ...{ id: 'coast', name: 'La costa', image: 'i', width: 2400, height: 1500, version: 0 },
  grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
  tokens: [aldric, goblin],
  drawings: [],
  stamp: 10,
};
const cave: MapResponse = { ...coast, id: 'cave', name: 'La cueva', tokens: [], stamp: 20 };

const settle = async () => {
  for (let step = 0; step < 12; step++) {
    await new Promise((resolve) => setTimeout(resolve));
  }
};

/** Sits somebody at the table, with the coast on it. */
async function sit(as = jon) {
  const server = new PretendServer()
    .on('GET /api/v1/session', { account: as, firstAccount: false })
    .on('GET /api/v1/campaigns/7/table', {
      ...{ map: 'coast', playersDraw: true, dm: as === nerea, stamp: 10 },
      healthShown: { enemies: 'WORD', companions: 'WORD' },
    })
    .on('GET /api/v1/campaigns/7/maps/coast', coast)
    .on('GET /api/v1/campaigns/7/maps/cave', cave);
  TestBed.configureTestingModule({
    providers: [
      ...server.providers,
      { provide: ActivatedRoute, useValue: { snapshot: { params: { id: '7' } } } },
      Live,
      Table,
      Creatures,
    ],
  });
  await TestBed.inject(Session).known();
  const table = TestBed.inject(Table);
  await settle();
  const { live } = server;
  const place = (id = 'aldric') => {
    const { x, y } = table.tokens().get(id)!;
    return [x, y];
  };
  const moved = (token: TokenView, x: number, y: number, stamp: number, by = 'nerea') =>
    live.says({
      ...{ type: 'TOKEN', map: 'coast', stamp, by },
      token: { ...token, x, y, version: token.version + 1 },
    });
  return { server, live, table, place, moved };
}

describe('the table', () => {
  it('shows what the server says, and nothing that is old or of another map', async () => {
    const { live, table, place, moved } = await sit();
    expect(table.map()?.name).toBe('La costa');
    expect(table.status()).toBe('open');

    moved(aldric, 350, 250, 11);
    await settle();
    expect(place()).toEqual([350, 250]);

    // It came with the map, so it is already there.
    moved(aldric, 950, 950, 10);
    live.says({ type: 'TOKEN_GONE', map: 'cave', stamp: 12, by: 'nerea', token: 'aldric' });
    await settle();
    expect(place()).toEqual([350, 250]);

    live.says({ type: 'TOKEN_GONE', map: 'coast', stamp: 13, by: 'nerea', token: 'goblin' });
    live.says({ type: 'DRAWING', map: 'coast', stamp: 14, drawing: line });
    await settle();
    expect([...table.tokens().keys()]).toEqual(['aldric']);
    expect([...table.drawings().keys()]).toEqual(['line']);
  });

  it('hears all the parts of one change, although they have the same number', async () => {
    const { table, place, moved } = await sit();
    moved(aldric, 350, 250, 11);
    moved(goblin, 550, 250, 11);
    await settle();

    expect(place()).toEqual([350, 250]);
    expect(table.tokens().get('goblin')!.x).toBe(550);
  });

  it('does not miss what happens while the map is on its way', async () => {
    const { server, live, table, place, moved } = await sit();
    server.on('GET /api/v1/campaigns/7/maps/coast', () => {
      // One is already in the answer, and the other one is not.
      moved(aldric, 850, 250, 30);
      moved({ ...aldric, version: 1 }, 950, 250, 31);
      return { ...coast, tokens: [{ ...aldric, x: 850, version: 1 }], stamp: 30 };
    });

    live.cut();
    await vi.waitFor(() => expect(live.connections).toBe(2));
    await settle();

    expect(place()).toEqual([950, 250]);
    expect(table.tokens().get('aldric')?.version).toBe(2);
  });

  it('introduces itself with the token of the forms', async () => {
    document.cookie = 'XSRF-TOKEN=secreto';
    const { live } = await sit();

    expect(live.introduction?.['X-XSRF-TOKEN']).toBe('secreto');
  });

  it('explains why it cannot be opened', async () => {
    const { live, table } = await sit();
    live.judge = () => 'CAMPAIGN_NOT_FOUND';

    live.cut();
    await vi.waitFor(() => expect(table.problem()).toBeDefined());

    await settle();
    expect(live.connections).toBe(2);
  });
});

describe('a token', () => {
  it('goes at once where it is put, and the server is told', async () => {
    const { live, table, place } = await sit();

    void table.move('aldric', { x: 350, y: 450 });
    expect(place()).toEqual([350, 450]);

    await settle();
    expect(live.commands).toEqual([
      { type: 'MOVE_TOKEN', token: 'aldric', x: 350, y: 450, version: 0 },
    ]);
  });

  it('goes back by itself when the server says no', async () => {
    const { live, table, place } = await sit();
    live.judge = () => 'TOKEN_CHANGED';

    void table.move('aldric', { x: 350, y: 450 });
    await settle();

    expect(place()).toEqual([150, 250]);
    expect(table.notice()?.text).toBe('Alguien ha sido más rápido con esta ficha.');
    expect(table.canUndo()).toBe(false);
  });

  it('waits for one step before taking the next, because each one needs the version of the last', async () => {
    const { live, table, place } = await sit();
    let stamp = 10;
    live.judge = (command) => {
      const { x, y, version } = command as unknown as { x: number; y: number; version: number };
      live.says({
        ...{ type: 'TOKEN', map: 'coast', stamp: ++stamp, by: 'jon' },
        token: { ...aldric, x, y, version: version + 1 },
      });
      return undefined;
    };

    void table.move('aldric', { x: 250, y: 250 });
    void table.move('aldric', { x: 350, y: 250 });
    void table.move('aldric', { x: 450, y: 250 });
    expect(place()).toEqual([450, 250]);
    await settle();

    expect(live.commands.map(({ version }) => version)).toEqual([0, 1, 2]);
    expect(place()).toEqual([450, 250]);
  });

  it('can be changed before the server has said that it is there', async () => {
    const { live, table } = await sit(nerea);
    const creatures = TestBed.inject(Creatures);
    const skeleton = pretendToken('skeleton', 'Esqueleto');
    live.judge = ({ type }) => {
      if (type === 'PUT_TOKEN') {
        live.says({ type: 'TOKEN', map: 'coast', stamp: 11, by: 'nerea', token: skeleton });
      }
      return undefined;
    };

    table.put(skeleton);
    void creatures.look('skeleton', { size: 2 });
    expect(table.tokens().get('skeleton')?.creature.size).toBe(2);

    await settle();
    expect(live.commands).toMatchObject([
      { type: 'PUT_TOKEN', id: 'skeleton', creature: { name: 'Esqueleto', size: 1 } },
      { type: 'EDIT_CREATURE', token: 'skeleton', size: 2, version: 0 },
    ]);
  });

  it('says whether a change was done', async () => {
    const { live } = await sit(nerea);
    const creatures = TestBed.inject(Creatures);

    expect(await creatures.hide('goblin', true)).toBe(true);
    live.judge = () => 'TOKEN_CHANGED';
    expect(await creatures.look('goblin', { name: 'Jefe' })).toBe(false);
    expect(await creatures.look('nobody', { name: 'Jefe' })).toBe(false);
  });

  it('is only taken by whoever plays with it', async () => {
    const { table } = await sit();

    expect(table.take('goblin')).toBe(false);
    expect(table.take('aldric')).toBe(true);
  });

  it('is seen by the others while it is carried', async () => {
    const { live, table, place } = await sit();
    table.take('aldric');
    for (let x = 160; x <= 300; x += 10) {
      table.carry({ x, y: 250 });
    }
    // It is in the hand, and it has not moved from its place yet.
    expect(table.mine()).toEqual({ token: 'aldric', x: 300, y: 250 });
    expect(place()).toEqual([150, 250]);
    await vi.waitFor(() => expect(live.commands).toHaveLength(3));

    table.drop({ x: 350, y: 250 });
    expect(table.mine()).toBeUndefined();
    expect(place()).toEqual([350, 250]);
    await settle();

    const { commands } = live;
    // Not all of the steps, but always the last one.
    expect(commands.map(({ type }) => type)).toEqual([
      ...['TAKE_TOKEN', 'CARRY_TOKEN', 'CARRY_TOKEN', 'MOVE_TOKEN'],
    ]);
    expect(commands[2]).toMatchObject({ x: 300 });
  });

  it('slips away when somebody else was first', async () => {
    const { live, table } = await sit();
    live.judge = () => 'TOKEN_IN_ANOTHER_HAND';

    table.take('aldric');
    await settle();
    expect(table.mine()).toBeUndefined();
    expect(table.notice()?.text).toBe('Otra persona tiene esta ficha en la mano.');

    // Now it is known who has it, so there is no need to ask.
    live.says({
      type: 'PEOPLE',
      people: [{ account: 'nerea', name: 'Nerea', dm: true, here: true }],
    });
    live.says({ type: 'TOKEN_HELD', map: 'coast', by: 'nerea', token: 'aldric', x: 1, y: 1 });
    await settle();
    expect(table.take('aldric')).toBe(false);
    expect(table.notice()?.text).toBe('Nerea tiene esta ficha en la mano.');
  });
});

describe('after losing the connection', () => {
  it('comes back by itself with everything new', async () => {
    const { server, live, table, place } = await sit();

    live.cut();
    expect(table.status()).toBe('lost');
    expect(table.take('aldric')).toBe(false);
    expect(place()).toEqual([150, 250]);

    const now = { ...coast, tokens: [{ ...aldric, x: 750 }], stamp: 40 };
    server.on('GET /api/v1/campaigns/7/maps/coast', now);
    await vi.waitFor(() => expect(table.status()).toBe('open'));
    await settle();

    expect(place()).toEqual([750, 250]);
    expect(table.tokens().has('goblin')).toBe(false);
  });

  it('sends again what had no answer, unless it was already done', async () => {
    const { server, live, table } = await sit();
    const other = { ...line, id: 'other' };
    // Both get to the server, or perhaps not. Nobody can know.
    live.judge = () => {
      live.cut();
      return undefined;
    };
    table.draw(line);
    table.draw(other);
    await settle();
    live.judge = () => undefined;
    expect([...table.drawings().keys()]).toEqual(['line', 'other']);

    server.on('GET /api/v1/campaigns/7/maps/coast', { ...coast, drawings: [line], stamp: 40 });
    await vi.waitFor(() => expect(table.status()).toBe('open'));
    await settle();

    expect(live.commands.map(({ id }) => id)).toEqual(['line', 'other']);
    expect(live.commands.at(-1)).toMatchObject({ type: 'DRAW', id: 'other' });
  });

  it('asks again for what did not arrive, although it is connected', async () => {
    const { server, live, table, place } = await sit();
    const lost = refuses(0);
    server.on('GET /api/v1/campaigns/7/maps/coast', lost);
    live.cut();
    await vi.waitFor(() => expect(table.status()).toBe('open'));
    await settle();
    expect(place()).toEqual([150, 250]);

    const now = { ...coast, tokens: [{ ...aldric, x: 750 }], stamp: 40 };
    server.on('GET /api/v1/campaigns/7/maps/coast', now);
    await vi.waitFor(() => expect(place()).toEqual([750, 250]), 3000);
    expect(table.problem()).toBeUndefined();
  });

  it('sends what was left before anything new', async () => {
    const { live, table } = await sit();
    live.cut();
    void table.move('aldric', { x: 350, y: 250 });
    await settle();

    // It is connected again, but it still does not know how the map is.
    await vi.waitFor(() => expect(live.connections).toBe(2));
    void table.move('aldric', { x: 450, y: 250 });

    await vi.waitFor(() => expect(live.commands).toHaveLength(2));
    expect(live.commands.map(({ x }) => x)).toEqual([350, 450]);
  });

  it('asks for the password when the session has ended somewhere else', async () => {
    const { server, live } = await sit();
    server.on('GET /api/v1/session', { firstAccount: false });

    live.cut(4401);

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/entrar'));
    expect(live.connections).toBe(1);
  });
});

describe('another map', () => {
  const shown = { type: 'TABLE', stamp: 21, map: 'cave', playersDraw: true };

  it('takes the players with it', async () => {
    const { server, live, table } = await sit();
    server.on('GET /api/v1/campaigns/7/table', { ...shown, dm: false });

    live.says(shown);
    await settle();

    expect(table.map()?.name).toBe('La cueva');
    expect(table.tokens().size).toBe(0);
  });

  it('can be got ready by the DM while the others play', async () => {
    const { live, table } = await sit(nerea);

    await table.open('cave');
    expect(table.map()?.name).toBe('La cueva');
    expect(table.preparing()).toBe(true);
    live.says({ type: 'TABLE', stamp: 21, map: 'coast', playersDraw: false });
    await settle();
    expect(table.map()?.name).toBe('La cueva');
    expect(table.playersDraw()).toBe(false);

    live.says({ ...shown, stamp: 22 });
    await settle();
    expect(table.preparing()).toBe(false);
  });

  it('that has just been taken away is not a problem', async () => {
    const { server, live, table } = await sit();
    server.on('GET /api/v1/campaigns/7/maps/cave', () => {
      server.on('GET /api/v1/campaigns/7/table', { playersDraw: true, dm: false, stamp: 30 });
      return refuses(404, 'MAP_NOT_FOUND')(null);
    });
    server.on('GET /api/v1/campaigns/7/table', { ...shown, dm: false });

    live.says(shown);
    await settle();

    expect(table.map()).toBeUndefined();
    expect(table.problem()).toBeUndefined();
  });
});

describe('changing one’s mind', () => {
  it('takes a token back where it was, and there again', async () => {
    const { live, table, place } = await sit();
    void table.move('aldric', { x: 350, y: 250 });
    await settle();
    live.says({
      ...{ type: 'TOKEN', map: 'coast', stamp: 11, by: 'jon' },
      token: { ...aldric, x: 350, version: 1 },
    });
    await settle();

    await table.undo();
    expect(live.commands.at(-1)).toEqual({
      ...{ type: 'MOVE_TOKEN', token: 'aldric', x: 150, y: 250, version: 1 },
    });
    live.says({
      ...{ type: 'TOKEN', map: 'coast', stamp: 12, by: 'jon' },
      token: { ...aldric, version: 2 },
    });
    await settle();
    expect(place()).toEqual([150, 250]);
    expect(table.canRedo()).toBe(true);

    await table.redo();
    expect(live.commands.at(-1)).toMatchObject({ x: 350, version: 2 });
  });

  it('erases what was drawn', async () => {
    const { live, table } = await sit();
    table.draw(line);
    live.says({ type: 'DRAWING', map: 'coast', stamp: 11, drawing: line });
    await settle();

    await table.undo();

    expect(live.commands.at(-1)).toEqual({ type: 'ERASE', drawing: 'line' });
  });
});

describe('the fog', () => {
  const mesh = new PretendFog(coast, true).mesh;
  /** Some squares of the map, from left to right. */
  const land = (from: number, to: number) =>
    Area.where(mesh, (x, y) => x > from * 100 && x < to * 100 && y < 500);
  const door: WallView = {
    ...{ id: 'door', fromX: 500, fromY: 0, toX: 500, toY: 100 },
    ...{ door: true, open: false },
  };

  /** The DM, with the coast covered. */
  async function covered() {
    const game = await sit(nerea);
    const fog = new PretendFog(coast, true);
    fog.cover({ eyes: false, dark: false });
    let stamp = 10;
    const says = (news: object) =>
      game.live.says({ map: 'coast', stamp: ++stamp, by: 'nerea', ...news });
    says({ type: 'FOG', fog: fog.seen() });
    await settle();
    game.live.judge = (command) => {
      const news = fog.obey(command as unknown as TableCommand);
      if (news) {
        says(news);
      }
      return undefined;
    };
    return { ...game, fog };
  }

  it('opens at once where the DM says, and can be put back as it was', async () => {
    const { live, table } = await covered();
    table.uncover(land(2, 4));
    expect(table.fog()!.clear.has(350, 50)).toBe(true);
    await settle();

    // Only a part of this is new, so only that part goes back.
    table.uncover(land(3, 6));
    await settle();
    void table.undo();
    await settle();

    const { clear } = table.fog()!;
    expect([clear.has(350, 50), clear.has(550, 50)]).toEqual([true, false]);
    expect(live.commands.map(({ type }) => type)).toEqual(['UNCOVER', 'UNCOVER', 'COVER']);
  });

  it('does not say anything when there is nothing new to open', async () => {
    const { live, table } = await covered();
    table.uncover(land(2, 4));
    await settle();

    table.uncover(land(2, 3));
    await settle();

    expect(live.commands).toHaveLength(1);
  });

  it('comes back by itself when the server says no', async () => {
    const { live, table } = await covered();
    live.judge = () => 'NO_FOG';

    table.uncover(land(2, 4));
    expect(table.fog()!.clear.isEmpty).toBe(false);
    await settle();

    expect(table.fog()!.clear.isEmpty).toBe(true);
    expect(table.canUndo()).toBe(false);
  });

  it('keeps what only one of the players knows apart from what everybody does', async () => {
    const { table } = await covered();
    table.uncover(land(2, 4), 'jon');
    await settle();

    const fog = table.fog()!;
    expect(openFor(fog, 'jon').has(350, 50)).toBe(true);
    expect(openFor(fog).has(350, 50)).toBe(false);
  });

  it('has walls that come and go, and doors', async () => {
    const { live, table } = await covered();
    table.build([door]);
    table.openDoor('door', true);
    expect(table.walls().get('door')?.open).toBe(true);
    await settle();

    table.demolish('door');
    await settle();
    expect(table.walls().size).toBe(0);
    void table.undo();
    await settle();

    expect(table.walls().get('door')).toEqual({ ...door, open: true });
    expect(live.commands.map(({ type }) => type)).toEqual([
      ...['BUILD', 'OPEN_DOOR', 'DEMOLISH', 'BUILD'],
    ]);
  });
});
