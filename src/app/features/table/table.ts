import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { Api } from '../../core/api/api';
import { getMap, getTable, letPlayersDraw, showHealth } from '../../core/api/functions';
import {
  CombatCommand,
  DrawingView,
  HealthRulesView,
  TableCommand,
  TableResponse,
  TokenView,
  WallView,
} from '../../core/api/models';
import { isAboutTheTable, Live, LiveMessage, MapMessage } from '../../core/live/live';
import { ConnectionLost, explain, isACut, reasonOf } from '../../core/problems/problems';
import { Session } from '../../core/session/session';
import { Area } from '../../shared/geometry/area';
import { Place } from '../../shared/geometry/grid';
import { closed, Fog, openFor, opened as uncovered, readFog } from './fog';
import { after, NOTHING, opened, OpenMap, TableState, withOne, without } from './table-state';

/** What somebody has done and the server has not answered yet. The screen already shows it. */
export interface Step {
  /** What has to be asked. After a cut it can turn out that there is nothing left to ask. */
  command: () => TableCommand | CombatCommand | undefined;
  /** The ones about the combat go to another address. */
  to?: typeof COMBAT;
  tokens?: (tokens: ReadonlyMap<string, TokenView>) => ReadonlyMap<string, TokenView>;
  drawings?: (drawings: ReadonlyMap<string, DrawingView>) => ReadonlyMap<string, DrawingView>;
  fog?: (fog: Fog) => Fog;
  walls?: (walls: ReadonlyMap<string, WallView>) => ReadonlyMap<string, WallView>;
}

const COMBAT = '/combat';

/** Something that can be undone, and done again after that. */
interface Deed {
  undo: () => Promise<boolean>;
  redo: () => Promise<boolean>;
}

/** The token and the sheet of its creature change each on its own. */
export interface Versions {
  token: number;
  sheet: number;
}

/** Carrying a token tells the others where it is twenty times each second, and once in a while if it is still. */
const CARRY_EVERY = 50;
const STILL_HERE_EVERY = 20_000;
const DEEDS = 50;
/** Before asking again for what did not arrive, in milliseconds. */
const AGAIN = 1_000;

/**
 * The table of a campaign. It puts together what the server has said and what this person is doing: whatever is refused
 * disappears by itself, because it was never copied to the first part.
 */
@Injectable()
export class Table implements OnDestroy {
  private readonly api = inject(Api);
  private readonly live = inject(Live);
  private readonly account = inject(Session).account;

  readonly campaign = inject(ActivatedRoute).snapshot.params['id'] as string;

  private readonly said = signal<TableState>(NOTHING);
  private readonly steps = signal<readonly Step[]>([]);
  private readonly answer = signal<TableResponse | undefined>(undefined);
  /** The DM can have one open that is not on the table. */
  private readonly chosen = signal<string | undefined>(undefined);
  private readonly inHand = signal<({ token: string } & Place) | undefined>(undefined);
  private readonly failure = signal<unknown>(undefined);
  private readonly words = signal<{ text: string } | undefined>(undefined);

  readonly status = this.live.status;
  /** Why it could not be opened. */
  readonly problem = this.failure.asReadonly();
  /** Something to tell this person that is gone after a moment. */
  readonly notice = this.words.asReadonly();
  readonly people = this.live.people;
  readonly me = computed(() => this.account()?.id);

  readonly ready = computed(() => !!this.answer());
  readonly dm = computed(() => !!this.answer()?.dm);
  readonly playersDraw = computed(() => !!this.answer()?.playersDraw);
  readonly canDraw = computed(() => this.dm() || this.playersDraw());
  /** What the players see of the health of the others. */
  readonly healthShown = computed(() => this.answer()?.healthShown);
  readonly onTable = computed(() => this.answer()?.map);
  readonly map = computed(() => this.said().map);
  /** The players are looking at another one, or at none. */
  readonly preparing = computed(() => !!this.map() && this.map()!.id !== this.onTable());

  readonly tokens = computed(() =>
    this.steps().reduce((tokens, step) => step.tokens?.(tokens) ?? tokens, this.said().tokens),
  );
  /** The server does the sums of a combat, so nothing in here is guessed. */
  readonly combat = computed(() => this.said().combat);
  readonly drawings = computed(() =>
    this.steps().reduce(
      (drawings, step) => step.drawings?.(drawings) ?? drawings,
      this.said().drawings,
    ),
  );
  /** Reading it takes a moment, so it is only done when it is another one. */
  private readonly fogSaid = computed(() => {
    const [map, fog] = [this.fogMap(), this.said().fog];
    return map && fog ? readFog(map, fog) : undefined;
  });
  private readonly fogMap = computed(() => this.said().map, { equal: isAsBig });
  /** What covers the map, if anything does. */
  readonly fog = computed(() =>
    this.steps().reduce((fog, step) => fog && (step.fog?.(fog) ?? fog), this.fogSaid()),
  );
  /** Only the DM knows where they are. */
  readonly walls = computed(() =>
    this.steps().reduce((walls, step) => step.walls?.(walls) ?? walls, this.said().walls),
  );
  /** What this person has in the hand, and what the others have in theirs. */
  readonly mine = this.inHand.asReadonly();
  readonly hands = computed(() => this.said().hands);
  readonly canUndo = computed(() => this.done().length > 0);
  readonly canRedo = computed(() => this.undone().length > 0);

  /** What has just happened, for whoever wants to show it and not only its result. */
  readonly news = new Subject<MapMessage>();

  private readonly done = signal<readonly Deed[]>([]);
  private readonly undone = signal<readonly Deed[]>([]);
  /** What arrives while a map is on its way waits here. */
  private heard?: MapMessage[];
  private loads = 0;
  /**
   * What is done with a token waits for what was done before with it: each change needs the version that the last one
   * left, and none of them can arrive before the token itself.
   */
  private readonly turns = new Map<string, Promise<boolean>>();
  /** After a cut, what was left without an answer goes before anything new. */
  private catchingUp = Promise.resolve();
  /** What had been sent, or was going to be, when the connection was lost. */
  private readonly lost = new Set<Step>();
  private lastCarry = 0;
  private carryLater?: ReturnType<typeof setTimeout>;

  constructor() {
    this.live.messages.subscribe((message) => this.hear(message));
    this.live.inside.subscribe(() => {
      this.catchingUp = this.load().then(() => this.sendAgain());
    });
    this.live.refused.subscribe((problem) => this.failure.set(problem));
    this.live.enter(this.campaign);
  }

  ngOnDestroy(): void {
    clearTimeout(this.carryLater);
  }

  /** Goes to a map without taking anybody there. Without one, back to the table. */
  open(map?: string): Promise<void> {
    this.chosen.set(map === this.onTable() ? undefined : map);
    return this.load();
  }

  nameOf(account: string): string {
    return this.live.nameOf(account);
  }

  obeys(token: TokenView): boolean {
    return this.dm() || this.isMine(token);
  }

  isMine({ creature: { owner } }: TokenView): boolean {
    return !!owner && owner === this.me();
  }

  canErase({ author }: DrawingView): boolean {
    return this.dm() || (!!author && author === this.me());
  }

  say(text: string): void {
    this.words.set({ text });
  }

  letPlayersDraw(allowed: boolean): Promise<void> {
    return this.orSay(
      this.api.invoke(letPlayersDraw, { campaign: this.campaign, body: { allowed } }),
    );
  }

  showHealth(rules: HealthRulesView): Promise<void> {
    return this.orSay(this.api.invoke(showHealth, { campaign: this.campaign, body: rules }));
  }

  // Tokens

  /** It is in the hand at once. If somebody else had it, it slips away. */
  take(id: string): boolean {
    const token = this.tokens().get(id);
    if (!token || this.status() !== 'open' || !this.obeys(token)) {
      return false;
    }
    const other = this.hands().get(id);
    if (other && other.by !== this.me()) {
      this.say(`${this.nameOf(other.by)} tiene esta ficha en la mano.`);
      return false;
    }
    this.inHand.set({ token: id, x: token.x, y: token.y });
    this.stillHere();
    this.ask({ type: 'TAKE_TOKEN', token: id }).catch((problem: unknown) => {
      if (this.inHand()?.token === id) {
        this.openHand();
        this.explain(problem);
      }
    });
    return true;
  }

  carry(place: Place): void {
    this.inHand.update((hand) => hand && { ...hand, x: place.x, y: place.y });
    const wait = this.lastCarry + CARRY_EVERY - Date.now();
    if (wait <= 0) {
      this.tellWhereItIs();
    } else {
      clearTimeout(this.carryLater);
      this.carryLater = setTimeout(() => this.tellWhereItIs(), wait);
    }
  }

  /** Puts it down. If it has not moved, it only lets go. */
  drop(place: Place): void {
    const hand = this.openHand();
    const token = hand && this.said().tokens.get(hand.token);
    if (token && (token.x !== place.x || token.y !== place.y)) {
      void this.move(token.id, place).then((done) => {
        if (!done && !this.inHand()) {
          // It cannot be there, and the others still see it in the hand.
          this.live.tell(this.address(), { type: 'LET_GO_TOKEN', token: token.id });
        }
      });
    } else if (hand) {
      this.live.tell(this.address(), { type: 'LET_GO_TOKEN', token: hand.token });
    }
  }

  /** It goes back to where it was. */
  letGo(): void {
    const hand = this.openHand();
    if (hand) {
      this.live.tell(this.address(), { type: 'LET_GO_TOKEN', token: hand.token });
    }
  }

  /** Whether it could be. */
  move(id: string, to: Place): Promise<boolean> {
    const from = this.tokens().get(id);
    if (!from) {
      return Promise.resolve(false);
    }
    const back = { x: from.x, y: from.y };
    const go = (place: Place) => () => this.moveTo(id, place);
    return this.deed(go(to), go(back));
  }

  turn(id: string, degrees: number): void {
    const token = this.tokens().get(id);
    if (token) {
      const { rotation } = token;
      const look = (angle: number) => () => this.lookTo(id, (angle + 360) % 360);
      void this.deed(look(rotation + degrees), look(rotation));
    }
  }

  put(token: TokenView): void {
    void this.deed(
      () => this.putDown(token),
      () => this.takeAway(token.id),
    );
  }

  remove(id: string): void {
    const token = this.tokens().get(id);
    if (token) {
      void this.deed(
        () => this.takeAway(id),
        () => this.putDown(token),
      );
    }
  }

  // Drawings

  draw(drawing: DrawingView): void {
    void this.deed(
      () => this.write(drawing),
      () => this.rub(drawing.id),
    );
  }

  erase(id: string): void {
    const drawing = this.drawings().get(id);
    if (drawing && this.canErase(drawing)) {
      void this.deed(
        () => this.rub(id),
        () => this.write(drawing),
      );
    }
  }

  eraseEverything(): Promise<void> {
    return this.orSay(this.ask({ type: 'ERASE_EVERYTHING' }));
  }

  // The fog

  /** What was already open stays so, also if this is undone. */
  uncover(area: Area, only?: string): void {
    const fog = this.fog();
    const isNew = fog && area.without(openFor(fog, only));
    if (isNew && !isNew.isEmpty) {
      void this.deed(
        () => this.paintFog('UNCOVER', isNew, only),
        () => this.paintFog('COVER', isNew, only),
      );
    }
  }

  coverAgain(area: Area, only?: string): void {
    const fog = this.fog();
    if (fog) {
      const back = area.and(openFor(fog, only));
      void this.deed(
        () => this.paintFog('COVER', area, only),
        () => this.paintFog('UNCOVER', back, only),
      );
    }
  }

  private paintFog(type: 'UNCOVER' | 'COVER', area: Area, only?: string): Promise<boolean> {
    return this.do({
      command: () => ({ type, area: area.toText(), only }),
      fog: (fog) => (type === 'UNCOVER' ? uncovered : closed)(fog, area, only),
    });
  }

  build(walls: readonly WallView[]): void {
    const ids = walls.map(({ id }) => id);
    void this.deed(
      () => this.putWalls(walls),
      () => this.takeWalls(ids),
    );
  }

  demolish(id: string): void {
    const wall = this.walls().get(id);
    if (wall) {
      void this.deed(
        () => this.takeWalls([id]),
        () => this.putWalls([wall]),
      );
    }
  }

  openDoor(door: string, open: boolean): void {
    void this.do({
      command: () => ({ type: 'OPEN_DOOR', door, open }),
      walls: (walls) => {
        const wall = walls.get(door);
        return wall ? withOne(walls, { ...wall, open }) : walls;
      },
    });
  }

  private putWalls(walls: readonly WallView[]): Promise<boolean> {
    return this.do({
      command: () => ({ type: 'BUILD', walls: [...walls] }),
      walls: (all) => new Map([...all, ...walls.map((wall) => [wall.id, wall] as const)]),
    });
  }

  private takeWalls(walls: readonly string[]): Promise<boolean> {
    return this.do({
      command: () => ({ type: 'DEMOLISH', walls: [...walls] }),
      walls: (all) => without(all, walls),
    });
  }

  point({ x, y }: Place): void {
    this.live.tell(this.address(), { type: 'POINT', x, y });
  }

  // Undoing

  undo(): Promise<void> {
    return this.goBack(this.done, this.undone, (deed) => deed.undo());
  }

  redo(): Promise<void> {
    return this.goBack(this.undone, this.done, (deed) => deed.redo());
  }

  private async goBack(
    from: typeof this.done,
    to: typeof this.done,
    act: (deed: Deed) => Promise<boolean>,
  ): Promise<void> {
    const last = from().at(-1);
    if (last && this.status() === 'open') {
      from.update((deeds) => deeds.slice(0, -1));
      if (await act(last)) {
        to.update((deeds) => [...deeds, last]);
      }
    }
  }

  /** Something that can be undone later, with what does it and what undoes it. Each one says whether it could be. */
  async deed(redo: Deed['redo'], undo: Deed['undo']): Promise<boolean> {
    const isDone = await redo();
    if (isDone) {
      this.done.update((deeds) => [...deeds.slice(1 - DEEDS), { redo, undo }]);
      this.undone.set([]);
    }
    return isDone;
  }

  // Each thing with its command

  private moveTo(id: string, { x, y }: Place): Promise<boolean> {
    return this.change(
      id,
      (token) => ({ ...token, x, y }),
      ({ token: version }) => ({ type: 'MOVE_TOKEN', token: id, x, y, version }),
    );
  }

  private lookTo(id: string, rotation: number): Promise<boolean> {
    return this.change(
      id,
      (token) => ({ ...token, rotation }),
      ({ token: version }) => ({ type: 'TURN_TOKEN', token: id, rotation, version }),
    );
  }

  putDown(token: TokenView): Promise<boolean> {
    const { id, creature, x, y, rotation, hidden } = token;
    return this.inTurn(id, {
      command: () =>
        this.said().tokens.has(id)
          ? undefined
          : { type: 'PUT_TOKEN', id, creature, x, y, rotation, hidden },
      tokens: (tokens) => (tokens.has(id) ? tokens : withOne(tokens, token)),
    });
  }

  takeAway(id: string): Promise<boolean> {
    return this.inTurn(id, {
      command: () => (this.said().tokens.has(id) ? { type: 'REMOVE_TOKEN', token: id } : undefined),
      tokens: (tokens) => without(tokens, [id]),
    });
  }

  private write(drawing: DrawingView): Promise<boolean> {
    const { id, kind, points, words, colour, thickness, filled, hidden } = drawing;
    return this.do({
      command: () =>
        this.said().drawings.has(id)
          ? undefined
          : { type: 'DRAW', id, kind, points, words, colour, thickness, filled, hidden },
      drawings: (drawings) => (drawings.has(id) ? drawings : withOne(drawings, drawing)),
    });
  }

  private rub(id: string): Promise<boolean> {
    return this.do({
      command: () => (this.said().drawings.has(id) ? { type: 'ERASE', drawing: id } : undefined),
      drawings: (drawings) => without(drawings, [id]),
    });
  }

  /** The screen changes now, and the command goes when the one before has its answer. */
  change(
    id: string,
    how: (token: TokenView) => TokenView,
    command: (versions: Versions) => TableCommand,
  ): Promise<boolean> {
    // Always the ones of the first time, so that after a cut the server can tell whether somebody was quicker.
    let versions: Versions | undefined;
    const step: Step = {
      command: () => {
        const token = this.said().tokens.get(id);
        if (!token || isTheSame(token, how(token))) {
          return undefined;
        }
        versions ??= { token: token.version, sheet: token.creature.sheet?.version ?? 0 };
        return command(versions);
      },
      tokens: (tokens) => {
        const token = tokens.get(id);
        return token ? withOne(tokens, how(token)) : tokens;
      },
    };
    return this.inTurn(id, step);
  }

  /**
   * Something about the combat. The screen waits for the answer, which is what everybody else sees. If it is about one
   * token, it goes after whatever was being done with it.
   */
  fight(command: CombatCommand, token?: string): Promise<boolean> {
    const step: Step = { command: () => command, to: COMBAT };
    return token === undefined ? this.do(step) : this.inTurn(token, step);
  }

  private inTurn(id: string, step: Step): Promise<boolean> {
    this.steps.update((steps) => [...steps, step]);
    const before: Promise<unknown> = this.turns.get(id) ?? this.catchingUp;
    const turn = before.then(() => this.finish(step));
    this.turns.set(id, turn);
    void turn.then(() => this.turns.get(id) === turn && this.turns.delete(id));
    return turn;
  }

  private do(step: Step): Promise<boolean> {
    this.steps.update((steps) => [...steps, step]);
    return this.finish(step);
  }

  /** Whether it was done. If the connection is lost, nobody knows, and it waits to be sent again. */
  private async finish(step: Step): Promise<boolean> {
    const command = step.command();
    if (!command) {
      this.forget(step);
      return false;
    }
    try {
      await this.ask(command, step.to);
      this.forget(step);
      return true;
    } catch (problem) {
      if (problem instanceof ConnectionLost) {
        this.lost.add(step);
      } else {
        this.forget(step);
        this.explain(problem);
      }
      return false;
    }
  }

  /** If it was done before losing the connection, there is nothing left to ask. */
  private async sendAgain(): Promise<void> {
    for (const step of this.steps().filter((each) => this.lost.delete(each))) {
      await this.finish(step);
    }
  }

  private forget(step: Step): void {
    this.steps.update((steps) => steps.filter((each) => each !== step));
  }

  // The hand

  private openHand(): ({ token: string } & Place) | undefined {
    const hand = this.inHand();
    clearTimeout(this.carryLater);
    this.inHand.set(undefined);
    return hand;
  }

  private tellWhereItIs(): void {
    const hand = this.inHand();
    if (hand) {
      this.lastCarry = Date.now();
      this.live.tell(this.address(), { type: 'CARRY_TOKEN', ...hand });
      this.stillHere();
    }
  }

  /** The server opens a hand that says nothing for a while. */
  private stillHere(): void {
    clearTimeout(this.carryLater);
    this.carryLater = setTimeout(() => this.tellWhereItIs(), STILL_HERE_EVERY);
  }

  // What the server says

  private hear(message: LiveMessage): void {
    if (!isAboutTheTable(message)) {
      return;
    }
    if (this.heard) {
      this.heard.push(message);
    } else {
      this.understand(message);
    }
  }

  private understand(message: MapMessage): void {
    if (message.type === 'TABLE') {
      const before = this.answer();
      if (before && message.stamp > before.stamp) {
        const { map, playersDraw, healthShown, stamp } = message;
        this.answer.set({ ...before, map, playersDraw, healthShown, stamp });
        if (map !== before.map) {
          this.followTheTable(map);
        }
      }
      return;
    }
    this.said.update((state) => after(state, message));
    if (message.map === this.map()?.id) {
      this.news.next(message);
    }
  }

  /** Everybody goes to the new one, except a DM who is getting another one ready. */
  private followTheTable(map?: string): void {
    if (this.chosen() === map) {
      this.chosen.set(undefined);
    }
    if (!this.chosen() && this.map()?.id !== map) {
      this.letGo();
      this.done.set([]);
      this.undone.set([]);
      void this.load();
    }
  }

  /** Asks for the whole map. What is heard meanwhile is added at the end, if it was not already in it. */
  async load(): Promise<void> {
    const load = ++this.loads;
    const heard: MapMessage[] = (this.heard = this.heard ?? []);
    const { campaign } = this;
    try {
      const answer = await this.api.invoke(getTable, { campaign });
      const map = this.chosen() ?? answer.map;
      const state = map ? opened(await this.api.invoke(getMap, { campaign, map })) : NOTHING;
      if (load === this.loads) {
        this.heard = undefined;
        this.answer.set(answer);
        this.said.set(state);
        this.failure.set(undefined);
        heard.forEach((message) => this.understand(message));
      }
    } catch (problem) {
      if (load !== this.loads) {
        return;
      }
      this.heard = undefined;
      if (reasonOf(problem) === 'MAP_NOT_FOUND') {
        // Between one question and the other, the DM has put another map or has deleted this one.
        this.chosen.set(undefined);
        await this.load();
      } else if (!isACut(problem) || !this.answer()) {
        this.failure.set(problem);
      }
      if (isACut(problem) && this.status() === 'open') {
        // The connection is there, so it is not going to come back and ask by itself.
        await new Promise((done) => setTimeout(done, AGAIN));
        if (load === this.loads) {
          await this.load();
        }
      }
    }
  }

  private address(): string {
    return `/campaigns/${this.campaign}/maps/${this.map()?.id}`;
  }

  private ask(command: TableCommand | CombatCommand, to = ''): Promise<void> {
    return this.live.ask(this.address() + to, command);
  }

  private explain(problem: unknown): void {
    this.say(explain(problem));
  }

  private async orSay(work: Promise<void>): Promise<void> {
    try {
      await work;
    } catch (problem) {
      this.explain(problem);
    }
  }
}

const isAsBig = (one?: OpenMap, other?: OpenMap) =>
  one?.id === other?.id && one?.width === other?.width && one?.height === other?.height;

/** Whether a token would be left just as it was. */
function isTheSame(one: unknown, other: unknown): boolean {
  if (!isAnObject(one) || !isAnObject(other)) {
    return one === other;
  }
  return Object.keys({ ...one, ...other }).every((name) => isTheSame(one[name], other[name]));
}

const isAnObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
