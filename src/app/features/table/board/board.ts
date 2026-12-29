import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BlowKind, BlowView, TableMessage, TokenView } from '../../../core/api/models';
import { newId } from '../../../core/new-id';
import { Theme } from '../../../core/theme/theme';
import { Combat } from '../combat/combat';
import { CONDITIONS } from '../creature/conditions';
import { healthOf, partOf, toneOf } from '../creature/health';
import { LETTERS } from '../geometry/drawing';
import { freePlace, next, Place, snap, squareAt } from '../geometry/grid';
import { INKS } from '../inks';
import { Margins } from '../scene/eye';
import { Dress, Stage } from '../scene/stage';
import { Table } from '../table';
import { OpenMap } from '../table-state';
import { colourOf, newCreature, nextName, ringOf } from '../token-look';
import { Tools } from '../tools';
import { type Pick } from '../panels/bag-panel';
import { Actions, Measured, TAP } from './actions';
import { Action, Gestures } from './gestures';
import { tableImages } from './table-images';

/** A name over the map, for as long as somebody is interested in it, or the points that somebody has just lost. */
interface Tag {
  key: string | number;
  name: string;
  colour: string;
  /** Who has it in the hand. */
  by?: string;
  /** What is known of its health. */
  health?: string;
  points?: BlowKind;
  /** It goes with a token, or it stays in a place. */
  token?: string;
  place?: Place;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** How much each step of the buttons and of the keyboard brings the map nearer. */
const NEARER = 0.72;
/** How long it is said who has pointed, in milliseconds. */
const POINTED = 2_100;
/** How long the points that somebody has lost or got back go up, in milliseconds. */
const FLOATING = 1_500;
const EIGHTH = 45;
/** How near the edge one has to be to go on, and how much the map moves each time, in pixels. */
const EDGE = 40;
const PUSH = 9;

/** What the scene has to know of each token to draw it. */
const DRESS: Dress = {
  colour: ringOf,
  vital: ({ creature }) => {
    const part = partOf(creature);
    const seals = creature.states.map(({ condition }) => CONDITIONS[condition]);
    return { part, colour: toneOf(part ?? 0), seals };
  },
};

/** The map, with everything that can be done on it. */
@Component({
  selector: 'app-board',
  templateUrl: './board.html',
  styleUrl: './board.scss',
  host: { '[class.tilted]': 'tools.tilted()' },
})
export class Board {
  private readonly table = inject(Table);
  protected readonly combat = inject(Combat);
  private readonly theme = inject(Theme);
  protected readonly tools = inject(Tools);

  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly aroundPage = viewChild.required<ElementRef<HTMLElement>>('aroundPage');
  private readonly aroundTable = viewChild.required<ElementRef<HTMLElement>>('aroundTable');
  private readonly labels = viewChildren<ElementRef<HTMLElement>>('label');
  private readonly ruler = viewChild<ElementRef<HTMLElement>>('ruler');
  private readonly words = viewChild<ElementRef<HTMLInputElement>>('words');

  private readonly stage = signal<Stage | undefined>(undefined);
  private actions?: Actions;
  private gestures?: Gestures;
  private closed = false;

  /** Without a graphics card that can draw it, or if the browser does not let use it. */
  protected readonly cannotDraw = signal(false);
  protected readonly picture = signal<'coming' | 'here' | 'lost'>('coming');
  protected readonly measured = signal<Measured | undefined>(undefined);
  /** Where a text is being written. */
  protected readonly writing = signal<Place | undefined>(undefined);
  protected readonly said = signal('');
  private readonly hovered = signal<string | undefined>(undefined);
  private readonly dragging = signal(false);
  /** The ones that are only there for a moment. */
  private readonly passing = signal<readonly Tag[]>([]);
  private passed = 0;
  private readonly tries = signal(0);
  private shows = 0;

  protected readonly tokens = computed(() => [...this.table.tokens().values()]);
  protected readonly map = computed<OpenMap | undefined>(() => {
    const [map, trial] = [this.table.map(), this.tools.trial()];
    return map && trial ? { ...map, grid: trial } : map;
  });

  /** With what, and where. What is half done with one tool or on one map does not go on with another. */
  private readonly doing = computed(() =>
    [this.tools.tool(), this.tools.kind(), this.tools.marking(), this.table.map()?.id].join(' '),
  );
  private begun = '';

  protected readonly cursor = computed(() => {
    if (this.tools.tool() !== 'move' || this.tools.marking() || this.combat.targets()) {
      return 'aiming';
    }
    return this.dragging() ? 'dragging' : this.hovered() ? 'over' : '';
  });

  protected readonly tags = computed<Tag[]>(() => {
    const [hands, targets] = [this.table.hands(), this.combat.targets()];
    const chosen = targets?.keys() ?? [this.tools.chosen()?.id];
    const shown = new Set([...hands.keys(), ...chosen, this.hovered()]);
    // Whoever carries one knows which one it is, and the ruler goes there.
    shown.delete(this.table.mine()?.token);
    const names = this.tokens()
      .filter(({ id }) => shown.has(id))
      .map((token): Tag => {
        const { id, creature } = token;
        const by = hands.get(id)?.by;
        return {
          ...{ key: id, token: id, name: creature.name, colour: ringOf(token) },
          by: by && by !== this.table.me() ? this.table.nameOf(by) : undefined,
          health: targets?.has(id)
            ? targets.get(id) === 'half'
              ? 'la mitad'
              : 'todo el daño'
            : healthOf(creature),
        };
      });
    return [...names, ...this.passing()];
  });

  constructor() {
    afterNextRender(() => void this.start());
    inject(DestroyRef).onDestroy(() => {
      this.closed = true;
      this.stop();
    });
    effect(() => this.stage()?.setNight(this.theme.current() === 'dark'));
    effect(() => this.stage()?.stand(this.tools.tilted()));
    effect(() => {
      this.tries();
      const [stage, map] = [this.stage(), this.map()];
      if (stage) {
        void this.show(stage, map);
      }
    });
    effect(() => {
      const [drawings, me] = [this.table.drawings(), this.table.me()];
      this.stage()?.setDrawings(drawings, (id) => drawings.get(id)?.author === me);
    });
    effect(() => this.stage()?.setTokens(this.table.tokens(), DRESS));
    effect(() => this.stage()?.setHands(this.everyHand()));
    effect(() => this.stage()?.choose(this.combat.targets() ?? new Set([this.tools.chosen()?.id])));
    effect(() => this.stage()?.play(this.combat.playing()?.id));
    effect(() => {
      // It may arrive late, when somebody has already begun with the new tool.
      if (this.doing() !== this.begun) {
        untracked(() => this.forget());
      }
    });
    afterRenderEffect(() => this.words()?.nativeElement.focus({ preventScroll: true }));
    afterRenderEffect(() => {
      this.tags();
      this.measured();
      this.writing();
      untracked(() => this.follow());
    });
    this.table.news.pipe(takeUntilDestroyed()).subscribe((news) => this.tell(news));
  }

  // What the buttons around the map ask for

  zoom(nearer: boolean): void {
    this.look(({ eye }) => eye.zoom(nearer ? NEARER : 1 / NEARER));
  }

  showAll(): void {
    this.look(({ eye }) => eye.fit());
  }

  /** Whether a new token can be let go there, which is a place of the window. */
  has(at: Place): boolean {
    const { left, right, top, bottom } = this.margins();
    const { width, height } = this.size();
    return (
      !!this.map() && at.x > left && at.x < width - right && at.y > top && at.y < height - bottom
    );
  }

  /** Puts a new token there, or somewhere free near the middle. */
  put({ name, image, creature }: Pick, at?: Place): void {
    const [stage, map] = [this.stage(), this.map()];
    if (!stage || !map) {
      return;
    }
    const tokens = this.table.tokens();
    const place = at
      ? snap(map.grid, stage.eye.placeAt(at), creature?.size ?? 1)
      : freePlace(map.grid, stage.eye.placeAt(this.middle()), [...tokens.values()]);
    const id = newId();
    this.table.put({
      ...{ id, ...this.inside(place), rotation: 0, hidden: false, version: 0 },
      creature: creature ?? newCreature(nextName(name, tokens.values()), image),
    });
    this.tools.choose(id);
    this.tools.unnamed.set(image || creature ? undefined : id);
  }

  /** Shows where a token is, if it is not on the screen. */
  seek(id: string): void {
    const token = this.table.tokens().get(id);
    if (token) {
      this.look(({ eye }) => eye.show(token));
    }
  }

  /** Whether the key meant something here. */
  press({ key, shiftKey }: KeyboardEvent): boolean {
    const chosen = this.tools.chosen();
    const arrow = ARROWS[key];
    if (arrow) {
      this.step(arrow, chosen);
    } else if (key === '+' || key === '-') {
      this.zoom(key === '+');
    } else if (key === '0') {
      this.showAll();
    } else if (key === 'Enter' && this.actions?.unfinished) {
      this.actions.finish();
    } else if (key === 'Escape' && (this.actions?.unfinished || this.table.mine())) {
      this.forget();
    } else if (key === 'Escape' && chosen) {
      this.tools.choose();
    } else if (key.toLowerCase() === 'r' && chosen && this.table.obeys(chosen)) {
      this.table.turn(chosen.id, shiftKey ? -EIGHTH : EIGHTH);
    } else if ((key === 'Delete' || key === 'Backspace') && chosen && this.table.dm()) {
      this.focus();
      this.combat.remove(chosen);
    } else {
      return false;
    }
    return true;
  }

  focus(): void {
    this.surface().nativeElement.focus({ preventScroll: true });
  }

  protected tryAgain(): void {
    this.tries.update((tries) => tries + 1);
  }

  /** With the keyboard, being on a token is choosing it. */
  protected reach({ id, x, y }: TokenView): void {
    if (this.tools.chosen()?.id !== id) {
      this.tools.choose(id);
    }
    this.look(({ eye }) => eye.show({ x, y }));
  }

  protected describe(token: TokenView): string {
    const by = this.table.hands().get(token.id)?.by;
    const { name, owner, states } = token.creature;
    return [
      name,
      healthOf(token.creature),
      ...states.map(({ condition }) => CONDITIONS[condition].name),
      this.square(token),
      owner && `de ${this.table.nameOf(owner)}`,
      token.hidden && 'oculta',
      token.id === this.combat.playing()?.id && 'le toca',
      by && `en la mano de ${this.table.nameOf(by)}`,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected write(words: string): void {
    const place = this.writing();
    this.writing.set(undefined);
    if (place && words.trim()) {
      this.actions?.write(place, words.trim());
    }
  }

  protected leave(): void {
    this.hovered.set(undefined);
    this.stage()?.mark();
  }

  // The stage

  private async start(): Promise<void> {
    // The letters of the tokens are painted once, so they have to wait for it.
    await document.fonts?.load("800 40px 'Texturina Variable'").catch(() => undefined);
    if (this.closed) {
      return;
    }
    const canvas = document.createElement('canvas');
    let stage: Stage;
    if (!('WebGL2RenderingContext' in window)) {
      this.cannotDraw.set(true);
      return;
    }
    try {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      stage = new Stage(canvas, tableImages, still);
    } catch {
      this.cannotDraw.set(true);
      return;
    }
    const surface = this.surface().nativeElement;
    surface.prepend(canvas);
    // It happens in the tablets, when they have been with something else for a while.
    canvas.addEventListener('webglcontextlost', () => {
      if (this.stage() === stage) {
        this.stop();
        setTimeout(() => void this.start(), 300);
      }
    });
    stage.drawn = () => this.follow();
    this.actions = new Actions({
      ...{ stage, table: this.table, tools: this.tools },
      grid: () => this.map()!.grid,
      measured: (what) => this.measured.set(what),
      push: (at) => this.push(at),
      write: (at) => this.writing.set(at),
    });
    this.gestures = new Gestures(surface, {
      begin: (at, event) => this.begin(at, event),
      pan: (from, to) => this.look(({ eye }) => eye.pan(from, to)),
      zoom: (by, at) => this.look(({ eye }) => eye.zoom(by, at)),
      hover: (at) => this.hover(at),
    });
    stage.setNight(this.theme.current() === 'dark', true);
    this.fit(stage);
    stage.stand(this.tools.tilted(), true);
    const watcher = new ResizeObserver(() => this.fit(stage));
    for (const each of [
      surface,
      this.aroundPage().nativeElement,
      this.aroundTable().nativeElement,
    ]) {
      watcher.observe(each);
    }
    this.stop = () => {
      watcher.disconnect();
      this.gestures?.close();
      this.stage.set(undefined);
      this.actions = this.gestures = undefined;
      stage.dispose();
      canvas.remove();
      this.stop = () => undefined;
    };
    this.stage.set(stage);
  }

  private stop: () => void = () => undefined;

  private async show(stage: Stage, map?: OpenMap): Promise<void> {
    const show = ++this.shows;
    this.picture.set('coming');
    try {
      await stage.open(map);
      if (show === this.shows) {
        this.picture.set('here');
      }
    } catch {
      if (show === this.shows) {
        this.picture.set('lost');
      }
    }
  }

  /** What is free for the map is decided by the styles, which know how big the window is. */
  private fit(stage: Stage): void {
    const { width, height } = this.size();
    if (width && height) {
      stage.resize(width, height, {
        page: this.leftBy(this.aroundPage()),
        table: this.leftBy(this.aroundTable()),
      });
    }
  }

  private leftBy({ nativeElement }: ElementRef<HTMLElement>): Margins {
    const { width, height } = this.size();
    const { offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight } = nativeElement;
    return { left, top, right: width - left - offsetWidth, bottom: height - top - offsetHeight };
  }

  private margins(): Margins {
    return this.leftBy(this.tools.tilted() ? this.aroundTable() : this.aroundPage());
  }

  private size(): { width: number; height: number } {
    const { clientWidth: width, clientHeight: height } = this.surface().nativeElement;
    return { width, height };
  }

  private middle(): Place {
    const { left, right, top, bottom } = this.margins();
    const { width, height } = this.size();
    return { x: (left + width - right) / 2, y: (top + height - bottom) / 2 };
  }

  private look(how: (stage: Stage) => void): void {
    const stage = this.stage();
    if (stage) {
      how(stage);
      stage.wake();
    }
  }

  /** The names and the ruler go with what they are about, so they move each time that something is drawn. */
  private follow(): void {
    const stage = this.stage();
    if (!stage) {
      return;
    }
    const tags = this.tags();
    this.labels().forEach(({ nativeElement }, i) => {
      const at = tags[i] && this.over(stage, tags[i]);
      nativeElement.hidden = !at;
      if (at) {
        nativeElement.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
      }
    });
    const [ruler, measured] = [this.ruler()?.nativeElement, this.measured()];
    if (ruler && measured) {
      const { x, y } = stage.eye.over(measured.at);
      ruler.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 26px))`;
    }
    const [words, writing] = [this.words()?.nativeElement, this.writing()];
    if (words && writing) {
      const { x, y } = stage.eye.over(writing);
      const high = LETTERS[this.tools.thickness()] * stage.eye.scaleAt(writing);
      words.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      words.style.fontSize = `${Math.min(64, Math.max(18, high * 0.8))}px`;
      words.style.color = INKS[this.tools.colour()];
    }
  }

  /** Where a name goes, on the screen. */
  private over(stage: Stage, { token, place }: Tag): Place | undefined {
    if (place) {
      // If somebody points out of what is seen, at least one knows to which side.
      const { left, right, top, bottom } = this.margins();
      const { width, height } = this.size();
      const { x, y } = stage.eye.over(place);
      return {
        x: Math.min(width - right - 40, Math.max(left + 40, x)),
        y: Math.min(height - bottom - 8, Math.max(top + 40, y - stage.eye.scaleAt(place) - 6)),
      };
    }
    const at = stage.placeOf(token!);
    return at && { x: at.x, y: at.y - ((1 - stage.amountStanding) * at.size) / 2 - 8 };
  }

  // The fingers

  private begin(at: Place, event: PointerEvent): Action {
    const { actions, tools } = this;
    if (!actions || !this.map() || this.picture() !== 'here') {
      return {};
    }
    if (this.begun !== this.doing()) {
      this.forget();
      this.begun = this.doing();
    }
    if (tools.marking()) {
      return actions.mark(at);
    }
    if (this.combat.targets()) {
      return this.aiming(at);
    }
    switch (tools.tool()) {
      case 'draw':
        return actions.draw(at, event);
      case 'erase':
        return actions.erase(at);
      case 'measure':
        return actions.rule(at);
      case 'point':
        return actions.point(at);
      default:
        return this.moving(at, this.stage()!.tokenAt(at));
    }
  }

  /** Each tap says who gets the blow. The map can still be moved. */
  private aiming(at: Place): Action {
    const id = this.stage()!.tokenAt(at);
    const { move } = this.gestures!.panning(at);
    return {
      move,
      end: (now) => {
        if (id !== undefined && Math.hypot(now.x - at.x, now.y - at.y) < TAP) {
          this.combat.tap(id);
        }
      },
    };
  }

  private moving(at: Place, id?: string): Action {
    const token = id === undefined ? undefined : this.table.tokens().get(id);
    const action =
      token && this.table.obeys(token)
        ? this.actions!.carry(token, at)
        : this.gestures!.panning(at);
    const over = () => this.dragging.set(false);
    this.dragging.set(true);
    return {
      move: action.move,
      end: (now, event) => {
        over();
        action.end?.(now, event);
        if (Math.hypot(now.x - at.x, now.y - at.y) < TAP) {
          this.tools.choose(id);
        }
      },
      cancel: () => {
        over();
        action.cancel?.();
      },
    };
  }

  /** Whoever carries a token to the edge wants to go on, if there is more map on that side. */
  private push(at: Place): boolean {
    const [stage, map] = [this.stage(), this.map()];
    if (!stage || !map) {
      return false;
    }
    const { left, right, top, bottom } = this.margins();
    const { width, height } = this.size();
    const start = stage.eye.over({ x: 0, y: 0 });
    const end = stage.eye.over({ x: map.width, y: map.height });
    const way = (value: number, from: number, to: number, first: number, last: number) =>
      value < from + EDGE && first < from ? PUSH : value > to - EDGE && last > to ? -PUSH : 0;
    const x = way(at.x, left, width - right, start.x, end.x);
    const y = way(at.y, top, height - bottom, start.y, end.y);
    if (x || y) {
      this.look(({ eye }) => eye.pan(at, { x: at.x + x, y: at.y + y }));
    }
    return !!(x || y);
  }

  private hover(at: Place): void {
    const [stage, tool] = [this.stage(), this.tools.tool()];
    if (!stage || !this.map() || !this.actions) {
      return;
    }
    this.hovered.set(tool === 'move' ? stage.tokenAt(at) : undefined);
    if (tool === 'erase') {
      stage.mark(this.actions.drawingAt(at));
    } else if (tool === 'draw') {
      this.actions.aim(at);
    }
  }

  private forget(): void {
    this.gestures?.cancel();
    this.actions?.forget();
    this.writing.set(undefined);
    this.leave();
  }

  // The keyboard

  private step([x, y]: [number, number], chosen?: TokenView): void {
    const map = this.map();
    if (chosen && map && this.table.obeys(chosen)) {
      const place = this.inside(next(map.grid, chosen, chosen.creature.size, x, y));
      this.table.move(chosen.id, place);
      this.look(({ eye }) => eye.show(place));
    } else {
      const { x: mx, y: my } = this.middle();
      const far = 90;
      this.look(({ eye }) => eye.pan({ x: mx + x * far, y: my + y * far }, { x: mx, y: my }));
    }
  }

  // The others

  private everyHand(): Map<string, Place & { colour: string }> {
    const hands = new Map(
      [...this.table.hands()].map(([id, { by, x, y }]) => [id, { x, y, colour: colourOf(by) }]),
    );
    const [mine, me] = [this.table.mine(), this.table.me()];
    if (mine && me) {
      hands.set(mine.token, { x: mine.x, y: mine.y, colour: colourOf(me) });
    }
    return hands;
  }

  /** For whoever listens to the table instead of looking at it. */
  private tell(news: TableMessage): void {
    switch (news.type) {
      case 'POINTED':
        this.showWhoPoints(news);
        this.said.set(`${this.table.nameOf(news.by)} señala ${this.square(news)}.`);
        break;
      case 'TOKEN':
        if (news.blow) {
          this.showBlow(news.token, news.blow);
        }
        this.said.set(`${this.describe(news.token)}.`);
        break;
      case 'TOKEN_GONE':
        this.said.set('Se ha quitado una ficha.');
        break;
      case 'DRAWING':
        this.said.set(this.drawn(news.drawing));
    }
  }

  /** The amount is only there for whoever sees the numbers of their health. */
  private showBlow({ id }: TokenView, { kind, amount }: BlowView): void {
    if (kind !== 'TEMPORARY') {
      this.stage()?.strike(id, kind === 'HEAL');
    }
    if (amount !== undefined) {
      const name = `${kind === 'HURT' ? '−' : '+'}${amount}`;
      this.showFor(FLOATING, { name, colour: '', token: id, points: kind });
    }
  }

  private showFor(milliseconds: number, what: Omit<Tag, 'key'>): void {
    const tag = { ...what, key: ++this.passed };
    this.passing.update((all) => [...all, tag]);
    setTimeout(
      () => this.passing.update((all) => all.filter((each) => each !== tag)),
      milliseconds,
    );
  }

  private showWhoPoints({ by, x, y }: { by: string } & Place): void {
    const colour = colourOf(by);
    this.stage()?.point({ x, y }, colour);
    if (by !== this.table.me()) {
      this.showFor(POINTED, { name: this.table.nameOf(by), colour, place: { x, y } });
    }
  }

  private drawn({ author, words }: { author?: string; words?: string }): string {
    const who = author ? this.table.nameOf(author) : 'Alguien';
    return words ? `${who} ha escrito «${words}».` : `${who} ha dibujado en el mapa.`;
  }

  private square(place: Place): string {
    const { column, row } = squareAt(this.map()!.grid, place);
    return `columna ${column}, fila ${row}`;
  }

  private inside({ x, y }: Place): Place {
    const { width, height } = this.map()!;
    return { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
  }
}
