import { CombatCommand, CombatView, TokenView } from '../app/core/api/models';
import { entryOf } from './pretend-catalogue';
import { forOthers, PretendCombat } from './pretend-combat';
import { creatureOf } from './pretend-encounters';
import { open, PretendServer } from './pretend-server';
import { PretendStory } from './pretend-story';
import { pretendToken } from './pretend-token';

const here = '/api/v1/campaigns/7';
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
];

export const monster = (id: string, name: string, x: number): TokenView => {
  const entry = entryOf(name);
  return {
    ...pretendToken(id, name, { x, y: 250 }),
    creature: creatureOf(id, name, entry.id, entry.monster!),
  };
};

export const onTheMap = () => [
  pretendToken('aldric', 'Sir Aldric', { x: 150, y: 250, owner: 'jon', points: 38, most: 44 }),
  monster('aboleth', 'Aboleth', 500),
  monster('merrow', 'Merrow', 900),
];

/** Aldric first, then the aboleth and the merrow. It is the turn of the aboleth. */
export const fighting = (): CombatView => ({
  ...{ round: 1, playing: 'aboleth' },
  fighters: [
    { token: 'aldric', initiative: 20 },
    { token: 'aboleth', initiative: 16 },
    { token: 'merrow', initiative: 9 },
  ],
});

/** Sits somebody at the table. Without a graphics card, as here, everything works except the map itself. */
export async function sit({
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
  // Whoever has a sheet is on the map with it.
  for (const [id, creature] of story.party.characters) {
    const token = [...tokens.values()].find((each) => each.creature.id === id);
    if (token) {
      tokens.set(token.id, { ...token, creature });
    }
  }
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
    .on('GET /api/v1/account/dice', { enamel: 'RED' })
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
  for (let i = 0; i < 40 && !web.has('Mover'); i++) {
    await web.settle();
  }
  live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  const all = (what: string) => [...web.page.querySelectorAll<HTMLElement>(what)];
  return {
    ...{ ...web, server, story, party: story.party, pretend, tokens, find, all },
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    asked: (type: string) => live.commands.filter((command) => command.type === type),
    sheet: () => find('app-fighting h2')?.textContent,
    async click(what: string | HTMLElement) {
      (typeof what === 'string' ? find(what) : what).click();
      await web.settle();
    },
    async margin(part: string) {
      if (!find('app-margin')) {
        await web.press('Margen');
      }
      all('app-margin .parts button')
        .find((each) => each.textContent.trim() === part)!
        .click();
      await web.settle();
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
