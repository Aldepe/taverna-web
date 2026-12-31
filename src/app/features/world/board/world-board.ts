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
import { curve, lengthOf } from '../../../core/atlas/roads';
import { Theme } from '../../../core/theme/theme';
import { meshOver } from '../../../shared/geometry/area';
import { Place } from '../../../shared/geometry/grid';
import { address } from '../../../shared/images/address';
import { Action, Gestures } from '../../../shared/scene/gestures';
import { Margins } from '../../../shared/scene/eye';
import { loadPieces, loadTexture } from '../../../shared/scene/images';
import { type Cover } from '../../../shared/scene/veil';
import { MARKS } from '../../../shared/world/marks';
import { Stand } from '../scene/cutouts';
import { Region } from '../scene/names';
import { measuresOf } from '../scene/measures';
import { Land, WorldStage } from '../scene/world-stage';
import { Measure, Spot, World } from '../world';
import { Hands } from './hands';

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const NEARER = 0.72;
/** How far a finger can move and still be a tap, in pixels. */
export const TAP = 7;
/** How much one sees around the place that one flies to, in squares from top to bottom. */
const AROUND = 6.2;
/** A name does not have to be found out again in every picture. */
const TIDY = 140;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  text: { width: number; height: number };
}

interface Tip {
  text: string;
  measure?: Measure;
  at: Place;
}

/** The map of the world, with everything that can be done on it. */
@Component({
  selector: 'app-world-board',
  templateUrl: './world-board.html',
  styleUrl: './world-board.scss',
  host: { '[class.tilted]': 'world.tilted()' },
})
export class WorldBoard {
  protected readonly world = inject(World);
  private readonly theme = inject(Theme);

  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly around = viewChild.required<ElementRef<HTMLElement>>('around');
  private readonly labels = viewChildren<ElementRef<HTMLElement>>('label');

  readonly stage = signal<WorldStage | undefined>(undefined);
  private gestures?: Gestures;
  private hands?: Hands;
  private closed = false;

  protected readonly cannotDraw = signal(false);
  protected readonly picture = signal<'coming' | 'here' | 'lost'>('coming');
  protected readonly hovered = signal<string | undefined>(undefined);
  protected readonly dragging = signal(false);
  protected readonly tip = signal<Tip | undefined>(undefined);
  private readonly tries = signal(0);
  private shows = 0;

  /** Where each name is on the screen, to know what somebody touches. */
  private boxes = new Map<string, Box>();
  private sizes = new Map<string, { width: number; height: number }>();
  private tidied = 0;

  protected readonly cursor = computed(() => {
    if (this.dragging()) {
      return 'dragging';
    }
    if (this.hovered()) {
      return 'over';
    }
    return this.world.tool() === 'look' ? '' : 'aiming';
  });

  private readonly land = computed<Land | undefined>(
    () => {
      const map = this.world.map();
      if (!map) {
        return undefined;
      }
      const { id, image, width, height, explored } = map;
      return { id, image, width, height, inPieces: !!explored && !this.world.dm() };
    },
    { equal: (a, b) => a?.id === b?.id && a?.inPieces === b?.inPieces },
  );
  private readonly cover = computed<Cover | undefined>(() => {
    const { map, dm, stroke, opens } = this.world;
    const clear = map()?.explored;
    const now = stroke();
    return (
      clear && {
        clear: now ? (opens() ? clear.with(now) : clear.without(now)) : clear,
        dim: clear.without(clear),
        through: dm(),
      }
    );
  });
  /** One that is being taken somewhere else is already there for whoever does it. */
  readonly carried = signal<{ id: string; at: Place } | undefined>(undefined);
  private readonly spots = computed(() => {
    const carried = this.carried();
    return this.world
      .spots()
      .map((spot) =>
        spot.id === carried?.id ? { ...spot, pin: { ...spot.pin, ...carried.at } } : spot,
      );
  });

  constructor() {
    afterNextRender(() => void this.start());
    inject(DestroyRef).onDestroy(() => {
      this.closed = true;
      this.stop();
    });
    effect(() => this.stage()?.setNight(this.theme.current() === 'dark'));
    effect(() => this.stage()?.stand(this.world.tilted()));
    effect(() => {
      this.tries();
      const [stage, land] = [this.stage(), this.land()];
      if (stage) {
        void untracked(() => this.show(stage, land));
      }
    });
    effect(() => {
      const [stage, cover] = [this.stage(), this.cover()];
      stage?.cover(cover).catch(() => this.picture.set('lost'));
    });
    effect(() => this.place());
    effect(() => this.stage()?.setRoads(this.world.roads()));
    effect(() => {
      const banner = this.world.map()?.banner;
      this.stage()?.setBanner(banner, !!banner?.place);
    });
    effect(() => {
      const [open, road] = [this.world.open(), this.world.road()];
      this.stage()?.highlight(open ?? road, this.hovered());
    });
    effect(() => {
      // By where they would go, while somebody is thinking about it.
      const trip = this.world.dm() ? this.world.trip() : undefined;
      if (this.world.tool() === 'look') {
        this.stage()?.sketch(trip?.line);
      }
    });
    effect(() => {
      const [stage, spot] = [this.stage(), this.world.open()];
      if (stage && spot) {
        untracked(() => this.fly(spot));
      }
    });
    effect(() => {
      this.world.tool();
      untracked(() => {
        this.gestures?.cancel();
        this.hands?.forget();
        this.tip.set(undefined);
      });
    });
    afterRenderEffect(() => {
      this.sizes = new Map(
        this.labels().map(({ nativeElement: it }) => [
          it.dataset['id']!,
          { width: it.offsetWidth, height: it.offsetHeight },
        ]),
      );
      this.world.tilted();
      untracked(() => this.follow());
    });
    this.world.atlas.journeys.pipe(takeUntilDestroyed()).subscribe(({ map, way }) => {
      if (map === this.world.map()?.id) {
        this.world.open.set(undefined);
        this.stage()?.travel(curve(way));
      }
    });
  }

  // What the buttons around the map ask for

  zoom(nearer: boolean): void {
    this.stage()?.look((eye) => eye.zoom(nearer ? NEARER : 1 / NEARER));
  }

  showAll(): void {
    this.stage()?.look((eye) => eye.fit());
  }

  focus(): void {
    this.surface().nativeElement.focus({ preventScroll: true });
  }

  protected tryAgain(): void {
    this.tries.update((tries) => tries + 1);
  }

  protected describe({ cover, pin, hidden }: Spot): string {
    return [
      cover.title,
      MARKS[pin.mark].toLocaleLowerCase('es'),
      this.world.map()?.banner?.place === cover.id && 'aquí está el grupo',
      hidden && 'los jugadores no lo ven',
    ]
      .filter(Boolean)
      .join(', ');
  }

  /** With the keyboard. The fingers go by another way. */
  protected reach(id: string): void {
    const { world } = this;
    if (world.tool() === 'pin') {
      const { pin } = world.spots().find((spot) => spot.id === id)!;
      world.placing.set({ at: pin, place: id });
    } else {
      if (world.tool() !== 'look') {
        world.use('look');
      }
      world.open.set(world.open() === id ? undefined : id);
    }
  }

  protected reveal({ pin }: Spot): void {
    this.stage()?.look((eye) => eye.show(pin));
  }

  protected press(event: KeyboardEvent): void {
    const arrow = ARROWS[event.key];
    if (arrow) {
      const { x, y } = this.middle();
      const far = 90;
      this.stage()?.look((eye) =>
        eye.pan({ x: x + arrow[0] * far, y: y + arrow[1] * far }, { x, y }),
      );
    } else if (event.key === '+' || event.key === '-') {
      this.zoom(event.key === '+');
    } else if (event.key === '0') {
      this.showAll();
    } else if (event.key === 'Enter' && event.target === event.currentTarget) {
      this.putHere();
    } else {
      return;
    }
    event.preventDefault();
  }

  /** Without a mouse, a new place goes in the middle of what is seen. */
  private putHere(): void {
    if (this.world.tool() === 'pin' && this.stage()) {
      this.world.placing.set({ at: this.placeAt(this.middle()) });
    }
  }

  // The stage

  private async start(): Promise<void> {
    // The names of the regions are painted once, so they have to wait for their letters.
    await document.fonts?.load("700 40px 'Texturina Variable'").catch(() => undefined);
    if (this.closed) {
      return;
    }
    const canvas = document.createElement('canvas');
    if (!('WebGL2RenderingContext' in window)) {
      this.cannotDraw.set(true);
      return;
    }
    let stage: WorldStage;
    try {
      const { campaign } = this.world.atlas;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      stage = new WorldStage(
        canvas,
        {
          map: (image, biggest) => loadTexture(address(image), biggest),
          piece: (map) => loadPieces(`/api/v1/campaigns/${campaign}/atlas/${map}`),
        },
        still,
      );
    } catch {
      this.cannotDraw.set(true);
      return;
    }
    const surface = this.surface().nativeElement;
    surface.prepend(canvas);
    canvas.addEventListener('webglcontextlost', () => {
      if (this.stage() === stage) {
        this.stop();
        setTimeout(() => void this.start(), 300);
      }
    });
    stage.drawn = () => this.follow();
    this.hands = new Hands(this, stage, this.world);
    this.gestures = new Gestures(surface, {
      begin: (at, event) => this.begin(at, event),
      pan: (from, to) => stage.look((eye) => eye.pan(from, to)),
      zoom: (by, at) => stage.look((eye) => eye.zoom(by, at)),
      hover: (at) => this.hover(at),
    });
    stage.setNight(this.theme.current() === 'dark', true);
    this.fit(stage);
    stage.stand(this.world.tilted(), true);
    const watcher = new ResizeObserver(() => this.fit(stage));
    watcher.observe(surface);
    watcher.observe(this.around().nativeElement);
    this.stop = () => {
      watcher.disconnect();
      this.gestures?.close();
      this.stage.set(undefined);
      this.gestures = this.hands = undefined;
      stage.dispose();
      canvas.remove();
      this.stop = () => undefined;
    };
    this.stage.set(stage);
  }

  private stop: () => void = () => undefined;

  private async show(stage: WorldStage, land?: Land): Promise<void> {
    const show = ++this.shows;
    this.picture.set('coming');
    try {
      await stage.open(land, this.cover());
      if (show === this.shows) {
        this.picture.set('here');
      }
    } catch {
      if (show === this.shows) {
        this.picture.set('lost');
      }
    }
  }

  private fit(stage: WorldStage): void {
    const { width, height } = this.size();
    if (width && height) {
      stage.resize(width, height, this.margins());
    }
  }

  private margins(): Margins {
    const { width, height } = this.size();
    const {
      offsetLeft: left,
      offsetTop: top,
      offsetWidth,
      offsetHeight,
    } = this.around().nativeElement;
    return { left, top, right: width - left - offsetWidth, bottom: height - top - offsetHeight };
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

  /** Puts the places and the names on the scene. */
  private place(): void {
    const [stage, map, spots] = [this.stage(), this.world.map(), this.spots()];
    if (!stage || !map) {
      return;
    }
    const { width, height, square } = measuresOf(map);
    const inWorld = ({ x, y }: Place) => ({
      x: (x - width / 2) / square,
      z: (y - height / 2) / square,
    });
    const stands: Stand[] = [];
    const regions: Region[] = [];
    for (const { id, pin, cover, hidden } of spots) {
      const { mark, size, turn } = pin;
      if (mark === 'REGION') {
        regions.push({ id, name: cover.title, size, turn, ...inWorld(pin) });
      } else {
        stands.push({ id, mark, size, hidden, ...inWorld(pin) });
      }
    }
    stage.setPlaces(stands, regions);
  }

  /** The place goes to the middle of what the sheet leaves free, once the sheet is there. */
  private fly(id: string): void {
    const spot = this.world.spots().find((each) => each.id === id);
    if (spot) {
      const near = spot.pin.mark === 'REGION' ? AROUND * 1.7 : AROUND;
      requestAnimationFrame(() => {
        const stage = this.stage();
        if (stage) {
          this.fit(stage);
          stage.fly(spot.pin, near);
        }
      });
    }
  }

  // The names go with their places

  private follow(): void {
    const stage = this.stage();
    if (!stage || this.picture() !== 'here') {
      return;
    }
    const { width, height } = this.size();
    const boxes = new Map<string, Box>();
    const spots = new Map(this.spots().map((spot) => [spot.id, spot]));
    for (const { nativeElement: label } of this.labels()) {
      const spot = spots.get(label.dataset['id']!);
      const text = this.sizes.get(label.dataset['id']!);
      if (!spot || !text) {
        continue;
      }
      const isRegion = spot.pin.mark === 'REGION';
      const box = stage.boxOf(spot.pin, spot.pin.size);
      const y = isRegion ? box.y - text.height / 2 : box.y + 3;
      const isSeen =
        stage.hasAppeared(spot.id) &&
        box.x > -90 &&
        box.x < width + 90 &&
        y > -40 &&
        y < height + 90;
      label.style.transform = `translate(${box.x}px, ${y}px) translateX(-50%)`;
      label.style.visibility = isSeen ? '' : 'hidden';
      if (isSeen) {
        boxes.set(spot.id, { ...box, y, height: isRegion ? 0 : box.height, text });
      }
    }
    this.boxes = boxes;
    const now = performance.now();
    if (now - this.tidied > TIDY) {
      this.tidied = now;
      this.tidy(spots);
    }
  }

  /** Two names do not fit in the same place, so the one of the bigger place stays. */
  private tidy(spots: ReadonlyMap<string, Spot>): void {
    const kept: Box[] = [];
    const quiet = new Set<string>();
    const open = this.world.open();
    const weight = (id: string) => (id === open ? 10 : spots.get(id)!.pin.size);
    for (const [id, box] of [...this.boxes].sort(([a], [b]) => weight(b) - weight(a))) {
      if (spots.get(id)!.pin.mark === 'REGION') {
        continue;
      }
      if (kept.some((other) => areOver(box, other))) {
        quiet.add(id);
      } else {
        kept.push(box);
      }
    }
    for (const { nativeElement: label } of this.labels()) {
      label.classList.toggle('quiet', quiet.has(label.dataset['id']!));
    }
  }

  /** The place that is under a finger: its drawing or its name. */
  spotAt(at: Place): string | undefined {
    let best: { id: string; far: number } | undefined;
    for (const [id, { x, y, width, height, text }] of this.boxes) {
      const isOnTheDrawing =
        height > 0 &&
        Math.abs(at.x - x) < Math.max(20, width / 2) &&
        at.y < y + 4 &&
        at.y > y - Math.max(34, height);
      const isOnTheName =
        height > 0 && Math.abs(at.x - x) < text.width / 2 && at.y >= y && at.y < y + text.height;
      const far = Math.hypot(at.x - x, at.y - (y - height / 2));
      if ((isOnTheDrawing || isOnTheName) && far < (best?.far ?? Infinity)) {
        best = { id, far };
      }
    }
    return best?.id ?? this.stage()?.regionAt(at);
  }

  // The fingers

  private begin(at: Place, event: PointerEvent): Action {
    if (this.picture() !== 'here' || !this.hands) {
      return {};
    }
    this.tip.set(undefined);
    this.focus();
    const action = this.hands.begin(at, event) ?? this.gestures!.panning(at);
    this.dragging.set(true);
    const over = () => this.dragging.set(false);
    return {
      move: action.move,
      end: (now, up) => {
        over();
        action.end?.(now, up);
        if (Math.hypot(now.x - at.x, now.y - at.y) < TAP) {
          this.hands?.tap(at);
        }
      },
      cancel: () => {
        over();
        action.cancel?.();
      },
    };
  }

  private hover(at: Place): void {
    const { stage, world } = { stage: this.stage(), world: this.world };
    if (!stage || this.picture() !== 'here' || world.tool() === 'lands') {
      return;
    }
    const spot = this.spotAt(at);
    const road = spot ? undefined : stage.roadAt(at, 9);
    this.hovered.set(spot ?? road);
    this.tip.set(road ? this.tipOf(road, at) : spot ? this.nameFor(spot) : undefined);
  }

  /** What a road is, over the finger. */
  tipOf(id: string, at: Place): Tip | undefined {
    const road = this.world.roads().find((each) => each.id === id);
    if (!road) {
      return undefined;
    }
    const long = lengthOf(road.line);
    const [from, to] = [road.from, road.to].map((end) => this.world.nameOf(end));
    return {
      text: `${from} – ${to}`,
      measure: this.world.measure(
        road.surface === 'SEA' ? { land: 0, sea: long } : { land: long, sea: 0 },
      ),
      at,
    };
  }

  showTip(tip?: Tip): void {
    this.tip.set(tip);
  }

  /** The name of one that had no room for it. */
  private nameFor(id: string): Tip | undefined {
    const box = this.boxes.get(id);
    const label = this.labels().find(({ nativeElement: it }) => it.dataset['id'] === id);
    return box && label?.nativeElement.classList.contains('quiet')
      ? { text: this.world.nameOf(id), at: { x: box.x, y: box.y - box.height } }
      : undefined;
  }

  /** The place of the map that is under one of the screen, without leaving the map. */
  placeAt(at: Place): Place {
    const { width, height } = this.world.map()!;
    const { x, y } = this.stage()!.eye.placeAt(at);
    return { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
  }

  mesh() {
    return meshOver(this.world.map()!);
  }
}

const areOver = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < (a.text.width + b.text.width) / 2 - 4 &&
  a.y < b.y + b.text.height - 2 &&
  b.y < a.y + a.text.height - 2;
