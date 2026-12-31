import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { TIE_KINDS } from '../../../core/story/ties';
import { Theme } from '../../../core/theme/theme';
import { ThingDisc } from '../../../shared/story/thing-disc';
import { push, settle, Star } from './forces';
import { Beam, NightSky } from './night-sky';
import { around, Knot, Thread } from '../../../shared/ties/threads';

/** Where one of them is drawn now, and how big. */
interface Seat {
  x: number;
  y: number;
  size: number;
}

const FLIES = 780;
/** How far from the middle of a disc the threads begin, in pixels. */
const DISC = 42;
/** As many as fit around somebody. */
export const MOST = 26;
const TAP = 5;
const [FARTHEST, NEAREST] = [0.12, 2.2];
/** From further than this, the names are only a stain. */
const READABLE = 0.42;
const CALM = 1000 / 24;

/**
 * Who has to do with whom. It is either one of them in the middle, with the rest around, or all of them in the sky. When
 * it changes, each one flies to its new place.
 */
@Component({
  selector: 'app-ties-web',
  imports: [ThingDisc],
  templateUrl: './ties-web.html',
  styleUrl: './ties-web.scss',
  host: {
    '[class.sky]': 'sky()',
    '(pointerdown)': 'down($event)',
    '(wheel)': 'wheel($event)',
  },
})
export class TiesWeb {
  readonly knots = input.required<readonly Knot[]>();
  readonly joined = input.required<readonly Thread[]>();
  readonly centre = input<string>();
  readonly sky = input(false);
  /** In the sky, the one whose threads shine. */
  readonly picked = input<string>();
  readonly chosen = output<string | undefined>();
  readonly opened = output<Thread>();

  private readonly theme = inject(Theme);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('night');
  private readonly nodes = viewChildren<ElementRef<HTMLElement>>('node');
  private readonly lines = viewChildren<ElementRef<SVGPathElement>>('line');
  private readonly tagged = viewChildren<ElementRef<HTMLElement>>('tagged');

  /** What is around the one in the middle. */
  private readonly ring = computed(() => {
    const centre = this.centre();
    const seen = new Set<string>();
    return centre
      ? around(this.joined(), centre)
          .filter(({ other }) => !seen.has(other) && seen.add(other))
          .slice(0, MOST)
      : [];
  });
  /** The ones that are over the one in the middle. */
  protected readonly above = computed(() => {
    const ring = this.sky() ? [] : this.ring();
    return new Set(
      ring.filter((_, i) => Math.sin(angleOf(i, ring.length)) < -0.2).map(({ other }) => other),
    );
  });
  protected readonly shown = computed(() => {
    if (this.sky()) {
      return this.knots();
    }
    const here = new Set([this.centre(), ...this.ring().map(({ other }) => other)]);
    return this.knots().filter(({ id }) => here.has(id));
  });
  protected readonly threads = computed(() =>
    this.sky() ? this.joined() : this.ring().map(({ thread }) => thread),
  );
  protected readonly tags = computed(() => {
    if (!this.sky()) {
      return this.ring();
    }
    const picked = this.picked();
    return picked ? around(this.joined(), picked) : [];
  });
  protected readonly near = computed(() => {
    const picked = this.picked();
    return new Set(picked ? [picked, ...this.tags().map(({ other }) => other)] : []);
  });
  private readonly many = computed(() => {
    const many = new Map<string, number>();
    this.joined().forEach(({ from, to }) =>
      [from, to].forEach((id) => many.set(id, (many.get(id) ?? 0) + 1)),
    );
    return many;
  });

  private readonly seats = new Map<string, Seat>();
  private goals = new Map<string, Seat>();
  private from?: ReadonlyMap<string, Seat>;
  private since = 0;
  private readonly stars = new Map<string, Star>();
  private heat = 0;
  private held?: string;
  private wasDragged = false;
  /** How somebody has moved the sky. */
  private readonly eye = { x: 0, y: 0, size: 1 };
  private room = { width: 0, height: 0 };
  private night?: NightSky;
  private frame = 0;
  private last = 0;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    const watcher = new ResizeObserver(() => this.measure());
    afterNextRender(() => {
      this.night = new NightSky(this.canvas().nativeElement);
      watcher.observe(this.host);
      this.measure();
    });
    afterRenderEffect(() => {
      // What there is, or who is in the middle, is different.
      this.shown();
      this.ring();
      this.sky();
      untracked(() => this.arrange());
    });
    afterRenderEffect(() => {
      this.tags();
      this.picked();
      untracked(() => {
        this.put();
        this.wake();
      });
    });
    effect(() => {
      this.theme.current();
      this.wake();
    });
    inject(DestroyRef).onDestroy(() => {
      watcher.disconnect();
      cancelAnimationFrame(this.frame);
      this.frame = -1;
    });
  }

  protected toneOf({ kind }: Thread): string {
    const tone = kind && TIE_KINDS[kind];
    return tone ? `light-dark(${tone.day}, ${tone.night})` : 'var(--soft)';
  }

  protected isNear({ from, to }: Thread): boolean {
    const picked = this.picked();
    return !!picked && (from === picked || to === picked);
  }

  /** How many others it has, besides the one in the middle. */
  protected more(id: string): number {
    return id === this.centre() ? 0 : (this.many().get(id) ?? 1) - 1;
  }

  /** What the drawing says with a line and a seal, for whoever listens to it. */
  protected alsoOf({ id, thing }: Knot): string {
    const tie = this.tags().find(({ other }) => other === id);
    return [tie && `, ${tie.words}`, thing.hidden && ', solo lo sabes tú'].filter(Boolean).join('');
  }

  protected touch(id: string): void {
    if (this.wasDragged) {
      this.wasDragged = false;
      return;
    }
    this.chosen.emit(this.sky() && this.picked() === id ? undefined : id);
  }

  // Where each one goes

  private measure(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (width && height && (width !== this.room.width || height !== this.room.height)) {
      this.room = { width, height };
      this.arrange();
    }
  }

  private arrange(): void {
    if (!this.room.width) {
      return;
    }
    const before = new Map([...this.seats].map(([id, seat]) => [id, { ...seat }]));
    this.goals = this.sky() ? this.inTheSky() : this.aroundTheMiddle();
    const { width, height } = this.room;
    // The new ones come out of the middle.
    this.from = this.still
      ? undefined
      : new Map(
          [...this.goals.keys()].map((id) => [
            id,
            before.get(id) ?? { x: width / 2, y: height / 2, size: 0.2 },
          ]),
        );
    this.since = performance.now();
    this.put();
    this.wake();
  }

  private aroundTheMiddle(): Map<string, Seat> {
    const { width, height } = this.room;
    const [x, y] = [width / 2, height / 2 - 14];
    const others = this.ring().map(({ other }) => other);
    const many = others.length;
    const isFull = many > 12;
    const small = Math.min(1, width / 900, height / 560);
    const size = (isFull ? 0.78 : many > 8 ? 0.95 : 1.15) * small;
    const rx = Math.min(width / 2 - 80 * small, 460);
    // The names go over the ones of above and under the rest, and they need their room.
    const room = (DISC + 58) * size;
    const [up, down] = [y - room, height - y - room];
    const goals = new Map<string, Seat>([[this.centre() ?? '', { x, y, size: 1.75 * small }]]);
    others.forEach((id, i) => {
      const angle = angleOf(i, many);
      // When there are too many for one round, they take turns in two.
      const far = isFull && i % 2 ? 0.62 : 1;
      const high = Math.sin(angle) * (Math.sin(angle) < 0 ? up : down);
      goals.set(id, { x: x + Math.cos(angle) * rx * far, y: y + high * far, size });
    });
    return goals;
  }

  private inTheSky(): Map<string, Seat> {
    const { stars } = this;
    const here = new Set(this.knots().map(({ id }) => id));
    [...stars.keys()].filter((id) => !here.has(id)).forEach((id) => stars.delete(id));
    const isNew = !stars.size;
    [...here].forEach((id, i) => {
      if (!stars.has(id)) {
        const angle = i * 2.4;
        stars.set(id, {
          ...{ x: Math.cos(angle) * (90 + i * 9), y: Math.sin(angle) * (60 + i * 6) },
          ...{ vx: 0, vy: 0 },
        });
      }
    });
    if (isNew) {
      settle(stars, this.joined(), this.wide);
      this.frameAll();
    } else {
      this.heat = 0.5;
    }
    return this.fromTheSky();
  }

  private get wide(): number {
    return this.room.width / this.room.height;
  }

  /** As they are seen after somebody has moved the sky or come nearer. */
  private fromTheSky(): Map<string, Seat> {
    const { eye, room } = this;
    const [cx, cy] = [room.width / 2, room.height / 2];
    return new Map(
      [...this.stars].map(([id, { x, y }]) => [
        id,
        {
          x: cx + x * eye.size + eye.x,
          y: cy + y * eye.size + eye.y,
          size: 0.8 * Math.min(1.25, Math.max(0.42, eye.size)),
        },
      ]),
    );
  }

  /** From as far as it takes to see all of them. */
  private frameAll(): void {
    const { width, height } = this.room;
    const [xs, ys] = [
      [...this.stars.values()].map(({ x }) => x),
      [...this.stars.values()].map(({ y }) => y),
    ];
    const [left, right] = [Math.min(...xs) - 90, Math.max(...xs) + 90];
    const [top, bottom] = [Math.min(...ys) - 60, Math.max(...ys) + 100];
    const size = Math.min(1.15, width / (right - left), height / (bottom - top));
    this.eye.size = Math.max(FARTHEST, size);
    this.eye.x = (-(left + right) / 2) * this.eye.size;
    this.eye.y = (-(top + bottom) / 2) * this.eye.size;
  }

  // The pictures

  private wake(): void {
    if (!this.frame) {
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (now: number): void => {
    if (this.frame < 0) {
      return;
    }
    this.frame = 0;
    const isSky = this.sky();
    const isMoving = !!this.from || this.heat > 0.001 || !!this.held;
    if (!isMoving && isSky && now - this.last < CALM) {
      this.wake();
      return;
    }
    const seconds = Math.min(0.04, (now - this.last) / 1000);
    this.last = now;
    if (isSky && (this.heat > 0.001 || this.held)) {
      push(this.stars, this.joined(), this.wide, seconds, Math.min(1, this.heat * 1.6), this.held);
      this.heat = Math.max(0, this.heat - seconds * 0.45);
      this.goals = this.fromTheSky();
    }
    if (isMoving) {
      this.put();
    }
    if (isSky) {
      this.night?.paint(this.room.width, this.room.height, now / 1000, this.beams());
    }
    if (isMoving || (isSky && !this.still)) {
      this.wake();
    }
  };

  private beams(): Beam[] {
    const picked = this.picked();
    return this.joined()
      .filter((thread) => thread.tie && (!picked || this.isNear(thread)))
      .flatMap(({ from, to, secret }) => {
        const [a, b] = [this.seats.get(from), this.seats.get(to)];
        return a && b ? [{ from: a, to: b, secret }] : [];
      });
  }

  /** Everything goes where it has to be in this picture. */
  private put(): void {
    const part = this.from ? Math.min(1, (performance.now() - this.since) / FLIES) : 1;
    const how = 1 - (1 - part) ** 3 * (1 - part * 0.6);
    const between = (a: number, b: number) => a + (b - a) * how;
    this.seats.clear();
    for (const [id, goal] of this.goals) {
      const old = this.from?.get(id) ?? goal;
      this.seats.set(id, {
        ...{ x: between(old.x, goal.x), y: between(old.y, goal.y) },
        size: between(old.size, goal.size),
      });
    }
    if (part === 1) {
      this.from = undefined;
    }
    for (const { nativeElement: node } of this.nodes()) {
      const seat = this.seats.get(node.dataset['id']!);
      if (seat) {
        node.style.transform = `translate(${seat.x}px, ${seat.y}px) scale(${seat.size})`;
      }
    }
    this.host.classList.toggle('distant', this.sky() && this.eye.size < READABLE);
    const threads = new Map(this.threads().map((thread) => [thread.id, thread]));
    for (const { nativeElement: line } of this.lines()) {
      const ends = this.endsOf(threads.get(line.dataset['id']!));
      line.setAttribute('d', ends ? `M${ends[0].x} ${ends[0].y}L${ends[1].x} ${ends[1].y}` : '');
    }
    this.putTags(threads);
  }

  private putTags(threads: ReadonlyMap<string, Thread>): void {
    const middle = this.sky() ? this.picked() : this.centre();
    for (const { nativeElement: tag } of this.tagged()) {
      const thread = threads.get(tag.dataset['id']!);
      const ends = this.endsOf(thread);
      if (!thread || !ends) {
        continue;
      }
      const [near, far] = thread.from === middle ? ends : [ends[1], ends[0]];
      const long = Math.hypot(far.x - near.x, far.y - near.y) || 1;
      // Under the one in the middle there is its name.
      const under = this.sky() ? 0 : Math.max(0, (far.y - near.y) / long);
      const part = 0.56 + 0.14 * under;
      const [x, y] = [near.x + (far.x - near.x) * part, near.y + (far.y - near.y) * part];
      tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }
  }

  /** From the edge of a disc to the edge of the other one. */
  private endsOf(thread?: Thread): [Seat, Seat] | undefined {
    const [a, b] = [this.seats.get(thread?.from ?? ''), this.seats.get(thread?.to ?? '')];
    if (!a || !b) {
      return undefined;
    }
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = Math.hypot(dx, dy) || 1;
    const at = (seat: Seat, way: number) => ({
      ...seat,
      x: seat.x + (dx / long) * DISC * seat.size * way,
      y: seat.y + (dy / long) * DISC * seat.size * way,
    });
    return [at(a, 1), at(b, -1)];
  }

  // The fingers. Only the sky moves.

  protected down(event: PointerEvent): void {
    if (!this.sky() || (event.target as Element).closest('.tag')) {
      return;
    }
    const id = (event.target as Element).closest<HTMLElement>('.node')?.dataset['id'];
    const start = { x: event.clientX, y: event.clientY };
    let last = start;
    const stop = new AbortController();
    const { signal } = stop;
    const go = (move: PointerEvent) => {
      const [dx, dy] = [move.clientX - last.x, move.clientY - last.y];
      last = { x: move.clientX, y: move.clientY };
      this.wasDragged ||= Math.hypot(last.x - start.x, last.y - start.y) > TAP;
      const star = this.stars.get(id ?? '');
      if (star) {
        this.held = id;
        star.x += dx / this.eye.size;
        star.y += dy / this.eye.size;
        star.vx = star.vy = 0;
        this.heat = Math.max(this.heat, 0.5);
      } else {
        this.eye.x += dx;
        this.eye.y += dy;
      }
      this.goals = this.fromTheSky();
      this.put();
      this.wake();
    };
    const over = () => {
      stop.abort();
      this.held = undefined;
      if (!id) {
        if (!this.wasDragged) {
          this.chosen.emit(undefined);
        }
        this.wasDragged = false;
      }
    };
    this.wasDragged = false;
    addEventListener('pointermove', go, { signal });
    addEventListener('pointerup', over, { signal });
    addEventListener('pointercancel', over, { signal });
  }

  protected wheel(event: WheelEvent): void {
    if (!this.sky()) {
      return;
    }
    event.preventDefault();
    const { left, top } = this.host.getBoundingClientRect();
    const { eye, room } = this;
    const [x, y] = [event.clientX - left - room.width / 2, event.clientY - top - room.height / 2];
    const size = Math.min(NEAREST, Math.max(FARTHEST, eye.size * Math.exp(-event.deltaY * 0.0012)));
    // What is under the mouse stays there.
    eye.x = x - ((x - eye.x) * size) / eye.size;
    eye.y = y - ((y - eye.y) * size) / eye.size;
    eye.size = size;
    this.goals = this.fromTheSky();
    this.put();
    this.wake();
  }
}

/** They begin at the top and go round. When there are only two, one goes at each side. */
const angleOf = (i: number, many: number) =>
  -Math.PI / 2 + (i / many) * Math.PI * 2 + (many === 2 ? Math.PI / 2 : 0);
