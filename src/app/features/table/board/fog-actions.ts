import { GridView, WallView } from '../../../core/api/models';
import { newId } from '../../../core/new-id';
import { Area, meshOver } from '../../../shared/geometry/area';
import { Place } from '../../../shared/geometry/grid';
import { DrawingView } from '../../../core/api/models';
import { toNumbers } from '../geometry/drawing';
import { Stage } from '../scene/stage';
import { Table } from '../table';
import { Tools } from '../tools';
import { TAP } from './actions';
import { Action } from './gestures';

export interface FogBench {
  stage: Stage;
  table: Table;
  tools: Tools;
  grid: () => GridView;
}

/** Two taps in less than this are one double tap. */
const DOUBLE = 350;
/** How near something a tap has to be to touch it, in squares. */
const NEAR = 0.45;

/** What the DM does with a finger to the fog and to the walls. */
export class FogActions {
  /** The corners of what is being marked or built tap by tap. */
  private corners: Place[] = [];
  private lastTap = 0;

  constructor(private readonly bench: FogBench) {}

  get unfinished(): boolean {
    return this.corners.length > 0;
  }

  paint(at: Place, event: PointerEvent): Action {
    switch (this.bench.tools.fogShape()) {
      case 'BRUSH':
        return this.rub(at);
      case 'BOX':
        return this.box(at);
      case 'OUTLINE':
        return this.byCorners(at, event);
    }
  }

  build(at: Place, event: PointerEvent): Action {
    switch (this.bench.tools.wallWork()) {
      case 'WALL':
        return this.byCorners(at, event);
      case 'ROOM':
        return this.room(at);
      case 'DOOR':
        return this.door(at);
      case 'DEMOLISH':
        return this.demolish(at);
    }
  }

  /** What there would be if the next tap was here. */
  aim(at: Place): void {
    const { stage, tools } = this.bench;
    if (tools.tool() === 'wall' && tools.wallWork() === 'DEMOLISH') {
      stage.markWall(this.wallAt(at));
    } else if (this.unfinished) {
      this.sketch([...this.corners, this.corner(at)]);
    }
  }

  finish(): void {
    const { corners } = this;
    this.forget();
    if (this.isBuilding) {
      this.raise(corners);
    } else if (corners.length > 2) {
      this.send(areaOf(this.mesh(), corners));
    }
  }

  forget(): void {
    const { stage, tools } = this.bench;
    this.corners = [];
    tools.fogStroke.set(undefined);
    stage.sketch();
    stage.sketchWalls();
    stage.markWall();
  }

  // The fog

  /** The DM sees it at once, and the players when the finger is lifted. */
  private rub(at: Place): Action {
    const { tools } = this.bench;
    const reach = tools.fogReach() * this.bench.grid().size;
    let last = this.placeOf(at);
    let area = Area.none(this.mesh());
    const go = (to: Place) => {
      area = area.with(stroke(area, last, to, reach));
      last = to;
      tools.fogStroke.set(area);
    };
    go(last);
    return {
      move: (now) => go(this.placeOf(now)),
      end: () => {
        this.send(area);
        tools.fogStroke.set(undefined);
      },
      cancel: () => tools.fogStroke.set(undefined),
    };
  }

  private box(at: Place): Action {
    const from = this.corner(at);
    const corners = (to: Place) => [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }];
    return {
      move: (now) => this.sketch(corners(this.corner(now))),
      end: (now) => {
        const to = this.corner(now);
        this.forget();
        this.send(areaOf(this.mesh(), corners(to)));
      },
      cancel: () => this.forget(),
    };
  }

  private send(area: Area): void {
    const { table, tools } = this.bench;
    if (area.isEmpty) {
      return;
    }
    if (tools.fogOpens()) {
      table.uncover(area, tools.fogFor());
    } else {
      table.coverAgain(area, tools.fogFor());
    }
  }

  // The walls

  private room(at: Place): Action {
    const from = this.corner(at);
    const around = (to: Place) => [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }, from];
    return {
      move: (now) => this.sketch(around(this.corner(now))),
      end: (now) => {
        const to = this.corner(now);
        this.forget();
        if (from.x !== to.x && from.y !== to.y) {
          this.raise(around(to));
        }
      },
      cancel: () => this.forget(),
    };
  }

  /** On a wall, it makes a hole for itself. A tap on a door opens it. */
  private door(at: Place): Action {
    const from = this.corner(at);
    const { stage } = this.bench;
    const door = (to: Place) => wallBetween(from, to, true);
    return {
      move: (now) => stage.sketchWalls([door(this.corner(now))]),
      end: (now) => {
        const to = this.corner(now);
        this.forget();
        if (from.x !== to.x || from.y !== to.y) {
          this.hang(from, to);
        }
      },
      cancel: () => this.forget(),
    };
  }

  private demolish(at: Place): Action {
    const rub = (now: Place) => {
      const found = this.wallAt(now);
      if (found) {
        this.bench.table.demolish(found);
      }
    };
    rub(at);
    return { move: rub };
  }

  private wallAt(at: Place): string | undefined {
    const { stage, table } = this.bench;
    const place = this.placeOf(at);
    const { size } = this.bench.grid();
    const reach = Math.max(NEAR / 2, 9 / Math.max(1, stage.eye.scaleAt(place))) * size;
    let nearest: { id: string; far: number } | undefined;
    for (const wall of table.walls().values()) {
      const far = distanceTo(wall, place);
      if (far < reach && far < (nearest?.far ?? Infinity)) {
        nearest = { id: wall.id, far };
      }
    }
    return nearest?.id;
  }

  private raise(corners: readonly Place[]): void {
    const walls = corners
      .slice(1)
      .map((to, i) => wallBetween(corners[i], to))
      .filter((wall) => wall.fromX !== wall.toX || wall.fromY !== wall.toY);
    if (walls.length) {
      this.bench.table.build(walls);
    }
  }

  /** The wall that goes by the door is left in two parts, one at each side of it. */
  private hang(from: Place, to: Place): void {
    const { table } = this.bench;
    const isOn = (wall: WallView, place: Place) =>
      !wall.door && distanceTo(wall, place) < this.bench.grid().size * 0.05;
    const wall = [...table.walls().values()].find((each) => isOn(each, from) && isOn(each, to));
    if (wall) {
      const start = { x: wall.fromX, y: wall.fromY };
      const end = { x: wall.toX, y: wall.toY };
      const isAhead = far(start, from) <= far(start, to);
      const [first, second] = isAhead ? [from, to] : [to, from];
      table.demolish(wall.id);
      this.raise([start, first]);
      this.raise([second, end]);
    }
    table.build([wallBetween(from, to, true)]);
  }

  // Both

  private get isBuilding(): boolean {
    return this.bench.tools.tool() === 'wall';
  }

  /** Each tap is a corner. A double tap ends it, and so does coming back to the first one. */
  private byCorners(at: Place, event: PointerEvent): Action {
    const corner = this.corner(at, event.altKey);
    const isSecondTap = Date.now() - this.lastTap < DOUBLE && this.unfinished;
    const [first] = this.corners;
    const isBack = this.corners.length > 2 && far(first, corner) < NEAR * this.bench.grid().size;
    if (isBack && this.isBuilding) {
      this.corners.push(first);
    } else if (!isSecondTap && !isBack) {
      this.corners.push(corner);
    }
    return {
      move: (now) => this.sketch([...this.corners, this.corner(now)]),
      end: (now) => {
        if (isSecondTap || isBack) {
          this.lastTap = 0;
          this.finish();
          return;
        }
        this.lastTap = Date.now();
        if (Math.hypot(now.x - at.x, now.y - at.y) > TAP * 3) {
          this.corners.push(this.corner(now));
          this.lastTap = 0;
        }
        this.aim(now);
      },
      cancel: () => this.forget(),
    };
  }

  private sketch(corners: readonly Place[]): void {
    const { stage, tools } = this.bench;
    if (this.isBuilding) {
      stage.sketchWalls(corners.slice(1).map((to, i) => wallBetween(corners[i], to)));
    } else {
      stage.sketch(outline(corners, tools.fogOpens()));
    }
  }

  /** The walls have to meet, so another corner that is near pulls, and then the squares. */
  private corner(at: Place, free = false): Place {
    const place = this.placeOf(at);
    if (!this.isBuilding) {
      return place;
    }
    const { size, kind, x, y } = this.bench.grid();
    const pull = NEAR * 0.6 * size;
    const ends = [...this.bench.table.walls().values()].flatMap((wall) => [
      { x: wall.fromX, y: wall.fromY },
      { x: wall.toX, y: wall.toY },
    ]);
    const nearest = [...this.corners, ...ends].reduce<Place | undefined>(
      (best, end) => (far(end, place) < (best ? far(best, place) : pull) ? end : best),
      undefined,
    );
    if (nearest || free || kind !== 'SQUARE') {
      return nearest ?? place;
    }
    const half = size / 2;
    const fit = (value: number, start: number) => {
      const line = Math.round((value - start) / half) * half + start;
      return Math.abs(line - value) < pull ? line : value;
    };
    return this.inside({ x: fit(place.x, x), y: fit(place.y, y) });
  }

  private mesh() {
    return meshOver(this.bench.table.map()!);
  }

  private placeOf(at: Place): Place {
    return this.inside(this.bench.stage.eye.placeAt(at));
  }

  private inside({ x, y }: Place): Place {
    const { width, height } = this.bench.table.map()!;
    return { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
  }
}

const far = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

function wallBetween(from: Place, to: Place, door = false): WallView {
  return { id: newId(), fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, door, open: false };
}

function distanceTo({ fromX, fromY, toX, toY }: WallView, { x, y }: Place): number {
  const [wx, wy] = [toX - fromX, toY - fromY];
  const along = ((x - fromX) * wx + (y - fromY) * wy) / (wx * wx + wy * wy || 1);
  const near = Math.min(1, Math.max(0, along));
  return Math.hypot(x - fromX - wx * near, y - fromY - wy * near);
}

/** What a round brush touches when it goes from a place to another. */
function stroke({ mesh }: Area, from: Place, to: Place, reach: number): Area {
  const line = { fromX: from.x, fromY: from.y, toX: to.x, toY: to.y } as WallView;
  return Area.where(mesh, (x, y) => distanceTo(line, { x, y }) <= reach, {
    left: Math.min(from.x, to.x) - reach,
    right: Math.max(from.x, to.x) + reach,
    top: Math.min(from.y, to.y) - reach,
    bottom: Math.max(from.y, to.y) + reach,
  });
}

/** What there is inside of some corners, also when the lines cross each other. */
export function areaOf(mesh: Area['mesh'], corners: readonly Place[]): Area {
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const isInside = (x: number, y: number) =>
    corners.reduce((inside, a, i) => {
      const b = corners[(i + 1) % corners.length];
      const crosses = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
      return crosses ? !inside : inside;
    }, false);
  return Area.where(mesh, isInside, {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  });
}

/** Golden for what is going to be opened, and black for what is going to be covered. */
const outline = (corners: readonly Place[], opens: boolean): DrawingView => ({
  ...{ id: 'outline', kind: corners.length > 2 ? 'POLYGON' : 'LINE', points: toNumbers(corners) },
  ...{ colour: opens ? 'GOLD' : 'BLACK', thickness: 'FINE', filled: true, hidden: false },
});
