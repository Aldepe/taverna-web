import { expect, Page } from '@playwright/test';
import { CombatCommand, CombatView, TokenView } from '../src/app/core/api/models';
import { forOthers, PretendCombat } from '../src/testing/pretend-combat';
import { pretendToken } from '../src/testing/pretend-token';
import { PretendStory } from '../src/testing/pretend-story';
import { Command, Judge } from '../src/testing/stomp';
import { jon, people, showPictures } from './pretend-campaign';
import { connect, PretendCable } from './pretend-live';
import { Answers, campaign, nerea, pretend } from './pretend-taverna';

export { jon, PICTURE } from './pretend-campaign';

interface Person {
  id: string;
  name: string;
}

const healthShown = { enemies: 'WORD', companions: 'WORD' };
const COLUMNS = 24;
const ROWS = 15;
export const coast = '55555555-0000-4000-8000-000000000001';
const cave = '55555555-0000-4000-8000-000000000002';

/** In the middle of a square, counting them from 1. */
const middle = (square: number) => (square - 0.5) * 100;

export const token = (
  id: string,
  name: string,
  column: number,
  row: number,
  more: Parameters<typeof pretendToken>[2] = {},
): TokenView => pretendToken(id, name, { x: middle(column), y: middle(row), ...more });

/** The part of the server that is behind a table, as long as only one person uses it. */
export class PretendTable {
  readonly commands: Command[] = [];
  readonly answers: Answers;
  /** A character that is not on any map. */
  readonly waiting = pretendToken('waiting', 'Téa', { owner: jon.id, points: 24, most: 31 });
  /** Says why a command is refused, or nothing. */
  judge: Judge = () => undefined;
  private live?: PretendCable;
  private stamp = 1;
  private readonly tokens: Map<string, TokenView>;
  private readonly combat: PretendCombat;

  constructor(
    private readonly page: Page,
    private readonly me: Person,
    tokens: TokenView[],
    combat: CombatView | undefined,
    onTable: string | undefined,
    readonly story: PretendStory,
  ) {
    this.tokens = new Map(tokens.map((each) => [each.id, each]));
    this.combat = new PretendCombat(this.tokens);
    this.combat.combat = combat;
    const dm = me === nerea;
    const here = `/campaigns/${campaign.id}`;
    const maps = [
      { id: coast, name: 'La costa', image: '1' },
      { id: cave, name: 'La cueva', image: '2' },
    ];
    this.answers = {
      'GET /session': { account: { ...me, email: 'one@example.com' }, firstAccount: false },
      [`GET ${here}`]: { ...campaign, role: dm ? 'DM' : 'PLAYER' },
      [`GET ${here}/table`]: { map: onTable, playersDraw: false, healthShown, dm, stamp: 1 },
      [`GET ${here}/characters`]: {
        stamp: 1,
        characters: [this.waiting.creature, ...story.party.characters.values()],
      },
      'GET /account/dice': { enamel: 'RED' },
      [`GET ${here}/maps`]: maps,
      [`GET ${here}/token-images`]: [{ id: '3', name: 'Dragón' }],
      [`GET ${here}/maps/${coast}`]: this.map(maps[0], tokens, combat),
      [`GET ${here}/maps/${cave}`]: this.map(maps[1], []),
      [`PUT ${here}/table/map`]: null,
    };
  }

  async open(): Promise<void> {
    this.story.encounters.arrive = (_map, tokens) => tokens.forEach((each) => this.change(each));
    await pretend(this.page, this.answers, this.story);
    await showPictures(this.page);
    this.live = await connect(this.page, people, (command, address) => this.obey(command, address));
    this.story.tell = this.live.says;
    await this.page.goto(`/campanas/${campaign.id}/mesa`);
    await expect(this.page.getByRole('button', { name: 'Medir' })).toBeVisible();
  }

  /** Something that the others do. */
  says(message: object): void {
    this.live!.says({ map: coast, stamp: ++this.stamp, by: jon.id, ...message });
  }

  cut(): Promise<void> {
    return this.live!.cut();
  }

  /** Where a square is seen while the whole map is on the page. */
  async seat(column: number, row: number): Promise<{ x: number; y: number }> {
    const box = await this.page.locator('.around-page').evaluate((frame) => {
      const { x, y, width, height } = frame.getBoundingClientRect();
      return { x, y, width, height };
    });
    const side = Math.min(box.width / COLUMNS, box.height / ROWS);
    return {
      x: box.x + box.width / 2 + (column - 0.5 - COLUMNS / 2) * side,
      y: box.y + box.height / 2 + (row - 0.5 - ROWS / 2) * side,
    };
  }

  async drag(from: [number, number], to: [number, number]): Promise<void> {
    const { mouse } = this.page;
    const [a, b] = [await this.seat(...from), await this.seat(...to)];
    await mouse.move(a.x, a.y);
    await mouse.down();
    await mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await mouse.move(b.x, b.y, { steps: 4 });
    await mouse.up();
  }

  /** Waits until the map is there, because before that a finger touches nothing. */
  async ready(): Promise<void> {
    await expect(this.page.getByText('Desenrollando el mapa…')).toBeHidden({ timeout: 30_000 });
  }

  private map(summary: object, tokens: TokenView[], combat?: CombatView): object {
    return {
      ...summary,
      ...{ width: COLUMNS * 100, height: ROWS * 100, version: 0, stamp: 1, drawings: [] },
      grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
      ...{ tokens: tokens.map((each) => this.seen(each)), combat },
    };
  }

  /** A player only gets the numbers of what is theirs. */
  private seen(token: TokenView): TokenView {
    const all = this.me === nerea || token.creature.owner === this.me.id;
    return all ? token : forOthers(token);
  }

  /** What the real one does with the commands that these tests need. */
  private obey(command: Command, address: string): string | undefined {
    if (!command.type) {
      return undefined;
    }
    this.commands.push(command);
    const refusal = this.judge(command, address);
    if (refusal) {
      return refusal;
    }
    const by = this.me.id;
    if (address.endsWith('/combat')) {
      this.fight(command as unknown as CombatCommand, by);
      return undefined;
    }
    const { type, token: id, ...fields } = command;
    const before = this.tokens.get(id as string);
    if (type === 'PUT_TOKEN') {
      this.change({ ...fields, version: 0 } as unknown as TokenView);
    } else if (type === 'DRAW') {
      this.says({ type: 'DRAWING', drawing: { ...fields, author: by } });
    } else if (type === 'EDIT_CREATURE') {
      this.change({ ...before!, creature: { ...before!.creature, ...fields } });
    } else if (before && type !== 'TAKE_TOKEN' && type !== 'CARRY_TOKEN') {
      this.change({ ...before, ...fields, version: before.version + 1 });
    }
    return undefined;
  }

  private change(token: TokenView): void {
    this.tokens.set(token.id, token);
    this.says({ type: 'TOKEN', by: this.me.id, token: this.seen(token) });
  }

  /** Something in the combat, that this person or somebody else does. */
  fight(command: CombatCommand, by = jon.id): void {
    for (const news of this.combat.obey(command)) {
      this.says({ by, ...news, ...(news.type === 'TOKEN' && { token: this.seen(news.token) }) });
    }
  }
}

/** Opens the table, with somebody at it. If it is empty, there is no map on it. */
export async function sitDown(
  page: Page,
  {
    me = nerea,
    tokens = [],
    combat,
    empty = false,
    story = new PretendStory(me.id, me === nerea),
  }: {
    me?: Person;
    tokens?: TokenView[];
    combat?: CombatView;
    empty?: boolean;
    story?: PretendStory;
  } = {},
): Promise<PretendTable> {
  const table = new PretendTable(page, me, tokens, combat, empty ? undefined : coast, story);
  await table.open();
  return table;
}
