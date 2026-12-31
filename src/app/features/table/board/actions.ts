import { DrawingKind, DrawingView, GridView, TokenView } from '../../../core/api/models';
import { newId } from '../../../core/new-id';
import { isOver, simplified, toNumbers } from '../geometry/drawing';
import { distance, gridFromMark, Place, snap } from '../../../shared/geometry/grid';
import { Action } from '../../../shared/scene/gestures';
import { Stage } from '../scene/stage';
import { Table } from '../table';
import { Tools } from '../tools';

/** A line with how long it is, next to the finger. */
export interface Measured {
  text: string;
  at: Place;
}

/** What the actions need from the page around them. */
export interface Bench {
  stage: Stage;
  table: Table;
  tools: Tools;
  grid: () => GridView;
  measured: (what?: Measured) => void;
  /** Moves the map a little when somebody gets to the edge of what is seen. Says whether it has. */
  push: (at: Place) => boolean;
  /** Opens a box to write in, over the map. */
  write: (at: Place) => void;
}

/** How far the finger has to go to be dragging and not tapping, in pixels of the screen. */
export const TAP = 6;
/** Two taps in less than this are one double tap. */
const DOUBLE = 350;

/** What each tool does with a finger. */
export class Actions {
  /** The corners of what is being drawn tap by tap. */
  private corners: Place[] = [];
  private lastTap = 0;

  constructor(private readonly bench: Bench) {}

  /** Whether there is something half drawn, which needs more taps or an end. */
  get unfinished(): boolean {
    return this.corners.length > 0;
  }

  carry(token: TokenView, at: Place): Action {
    const { stage, table, tools } = this.bench;
    tools.choose(token.id);
    const from = { x: token.x, y: token.y };
    const grip = this.placeOf(at);
    let hand: 'empty' | 'full' | 'over' = 'empty';
    let to = from;
    let last = { at, free: false };
    let frame = 0;
    const target = (place: Place, free: boolean) => {
      const under = { x: from.x + place.x - grip.x, y: from.y + place.y - grip.y };
      return free ? under : snap(this.bench.grid(), under, token.creature.size);
    };
    const follow = () => {
      const place = this.placeOf(last.at);
      table.carry(target(place, true));
      to = target(place, last.free);
      this.measure(from, to);
    };
    // At the edge the finger is still, and the map goes on under it.
    const goOn = () => {
      if (table.mine() && this.bench.push(last.at)) {
        follow();
      }
      frame = requestAnimationFrame(goOn);
    };
    const finish = () => {
      cancelAnimationFrame(frame);
      stage.measure();
      this.bench.measured();
    };
    return {
      move: (now, { altKey }) => {
        last = { at: now, free: altKey };
        // Tapping on it only chooses it.
        if (hand === 'empty' && far(at, now) >= TAP) {
          hand = table.take(token.id) ? 'full' : 'over';
          if (hand === 'full') {
            goOn();
          }
        }
        if (hand === 'full' && !table.mine()) {
          // Somebody else had it, or the map is not there any more.
          hand = 'over';
          finish();
        }
        if (hand === 'full') {
          follow();
        }
      },
      end: () => {
        finish();
        if (hand === 'full' && table.mine()) {
          table.drop(this.inside(to));
        }
      },
      cancel: () => {
        finish();
        if (hand === 'full') {
          table.letGo();
        }
        hand = 'over';
      },
    };
  }

  /** Nobody else sees the ruler. */
  rule(at: Place): Action {
    const { stage } = this.bench;
    const from = snap(this.bench.grid(), this.placeOf(at), 1);
    const finish = () => {
      stage.measure();
      this.bench.measured();
    };
    return {
      move: (now, { altKey }) => {
        const to = this.placeOf(now);
        this.measure(from, altKey ? to : snap(this.bench.grid(), to, 1));
      },
      end: finish,
      cancel: finish,
    };
  }

  point(at: Place): Action {
    this.bench.table.point(this.inside(this.placeOf(at)));
    return {};
  }

  /** Whatever the finger touches on its way. */
  erase(at: Place): Action {
    const rub = (now: Place) => {
      const found = this.drawingAt(now);
      if (found) {
        this.bench.table.erase(found);
      }
    };
    rub(at);
    return { move: rub };
  }

  /** The one that the eraser would take away, if it can. */
  drawingAt(at: Place): string | undefined {
    const { stage, table } = this.bench;
    const place = this.placeOf(at);
    const { size } = this.bench.grid();
    const reach = (8 / Math.max(1, stage.eye.scaleAt(place))) * size;
    return [...table.drawings().values()]
      .reverse()
      .find((drawing) => table.canErase(drawing) && isOver(drawing, place, size, reach))?.id;
  }

  draw(at: Place, event: PointerEvent): Action {
    const kind = this.bench.tools.kind();
    switch (kind) {
      case 'TEXT':
        return { end: (now) => this.bench.write(this.inside(this.placeOf(now))) };
      case 'FREEHAND':
        return this.byHand(at);
      case 'ARROW':
      case 'POLYGON':
        return this.byCorners(kind, at, event);
      default:
        return this.fromTo(kind, at, event);
    }
  }

  /** Ends what was being drawn tap by tap, if it is already something. */
  finish(): void {
    const kind = this.bench.tools.kind();
    const corners = this.corners;
    this.corners = [];
    this.bench.stage.sketch();
    if (corners.length >= (kind === 'POLYGON' ? 3 : 2)) {
      this.bench.table.draw(this.drawing(kind, corners));
    }
  }

  forget(): void {
    this.corners = [];
    this.bench.stage.sketch();
    this.bench.measured();
  }

  write(at: Place, words: string): void {
    this.bench.table.draw({ ...this.drawing('TEXT', [at]), words });
  }

  /** Three squares by three, over the ones that the map has printed. */
  mark(at: Place): Action {
    const { stage } = this.bench;
    const from = this.placeOf(at);
    const box = (to: Place) => {
      const side = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
      return {
        x: from.x + side * Math.sign(to.x - from.x || 1),
        y: from.y + side * Math.sign(to.y - from.y || 1),
      };
    };
    return {
      move: (now) =>
        stage.sketch({
          ...this.drawing('RECTANGLE', [from, box(this.placeOf(now))]),
          ...{ colour: 'RED', thickness: 'FINE', filled: true, hidden: false },
        }),
      end: (now) => {
        stage.sketch();
        if (far(at, now) > TAP * 3) {
          const { tools, grid } = this.bench;
          tools.trial.set(gridFromMark(grid(), from, box(this.placeOf(now))));
          tools.marking.set(false);
        }
      },
      cancel: () => stage.sketch(),
    };
  }

  private byHand(at: Place): Action {
    const { stage, table } = this.bench;
    const places = [this.inside(this.placeOf(at))];
    // What cannot be seen on the screen is not worth keeping.
    const tolerance = (0.7 / Math.max(1, stage.eye.scaleAt(places[0]))) * this.bench.grid().size;
    return {
      move: (_now, event) => {
        for (const each of steps(event)) {
          places.push(this.inside(this.placeOf(this.toCanvas(each, event, _now))));
        }
        stage.sketch(this.drawing('FREEHAND', simplified(places, tolerance)));
      },
      end: () => {
        stage.sketch();
        if (places.length > 1) {
          table.draw(this.drawing('FREEHAND', simplified(places, tolerance)));
        }
      },
      cancel: () => stage.sketch(),
    };
  }

  private fromTo(kind: DrawingKind, at: Place, { altKey }: PointerEvent): Action {
    const { stage, table } = this.bench;
    const from = this.fine(this.placeOf(at), altKey);
    return {
      move: (now, event) => {
        const to = this.fine(this.placeOf(now), event.altKey);
        stage.sketch(this.drawing(kind, [from, to]));
        this.bench.measured({ text: this.sizeOf(kind, from, to), at: to });
      },
      end: (now, event) => {
        const to = this.fine(this.placeOf(now), event.altKey);
        this.forget();
        if (from.x !== to.x || from.y !== to.y) {
          table.draw(this.drawing(kind, [from, to]));
        }
      },
      cancel: () => this.forget(),
    };
  }

  /** Each tap is a corner, and a double tap ends it. An arrow can also be made at once by dragging. */
  private byCorners(kind: DrawingKind, at: Place, { altKey }: PointerEvent): Action {
    const { stage } = this.bench;
    const corner = this.fine(this.placeOf(at), altKey);
    const isSecondTap = Date.now() - this.lastTap < DOUBLE && this.unfinished;
    if (!isSecondTap) {
      this.corners.push(corner);
    }
    return {
      move: (now, event) => {
        const next = this.fine(this.placeOf(now), event.altKey);
        stage.sketch(this.drawing(kind, [...this.corners, next]));
      },
      end: (now, event) => {
        if (isSecondTap) {
          this.lastTap = 0;
          this.finish();
          return;
        }
        this.lastTap = Date.now();
        if (far(at, now) > TAP * 3) {
          this.corners.push(this.fine(this.placeOf(now), event.altKey));
          this.lastTap = 0;
          if (kind === 'ARROW' && this.corners.length === 2) {
            this.finish();
            return;
          }
        }
        this.aim(now);
      },
      cancel: () => this.forget(),
    };
  }

  /** What it would look like with a corner where the mouse is. */
  aim(at: Place): void {
    if (this.unfinished) {
      const kind = this.bench.tools.kind();
      const next = this.fine(this.placeOf(at), false);
      this.bench.stage.sketch(this.drawing(kind, [...this.corners, next]));
    }
  }

  private drawing(kind: DrawingKind, places: Place[]): DrawingView {
    const { table, tools } = this.bench;
    return {
      ...{ id: newId(), author: table.me(), kind, points: toNumbers(places) },
      ...{ colour: tools.colour(), thickness: tools.thickness() },
      ...{ filled: tools.filled(), hidden: tools.secret() && table.dm() },
    };
  }

  private measure(from: Place, to: Place): void {
    this.bench.stage.measure(from, to);
    this.bench.measured({ text: this.inWords(distance(this.bench.grid(), from, to)), at: to });
  }

  private sizeOf(kind: DrawingKind, from: Place, to: Place): string {
    const { size } = this.bench.grid();
    const [wide, high] = [Math.abs(to.x - from.x) / size, Math.abs(to.y - from.y) / size];
    switch (kind) {
      case 'RECTANGLE':
        return `${tidy(wide)} × ${tidy(high)}`;
      case 'CIRCLE':
        return `Radio: ${this.inWords(Math.hypot(wide, high))}`;
      default:
        return this.inWords(Math.hypot(wide, high));
    }
  }

  private inWords(squares: number): string {
    const { metres } = this.bench.grid();
    const many = tidy(squares);
    return `${many} ${many === '1' ? 'casilla' : 'casillas'} · ${tidy(squares * metres)} m`;
  }

  /** The shapes go from corner to corner or from the middle of the squares, which is how the spells do. */
  private fine(place: Place, free: boolean): Place {
    const grid = this.bench.grid();
    const inside = this.inside(place);
    if (free || grid.kind !== 'SQUARE') {
      return inside;
    }
    const half = grid.size / 2;
    const fit = (value: number, start: number) => Math.round((value - start) / half) * half + start;
    return this.inside({ x: fit(inside.x, grid.x), y: fit(inside.y, grid.y) });
  }

  private inside({ x, y }: Place): Place {
    const { width, height } = this.bench.table.map()!;
    return { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
  }

  private placeOf(at: Place): Place {
    return this.bench.stage.eye.placeAt(at);
  }

  private toCanvas(step: PointerEvent, last: PointerEvent, at: Place): Place {
    return { x: at.x + step.clientX - last.clientX, y: at.y + step.clientY - last.clientY };
  }
}

/** The browser joins several steps of a quick hand in one event. */
const steps = (event: PointerEvent): PointerEvent[] => {
  const all = event.getCoalescedEvents?.() ?? [];
  return all.length ? all : [event];
};

const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

const tidy = (value: number) =>
  (Math.round(value * 10) / 10).toLocaleString('es', { maximumFractionDigits: 1 });
