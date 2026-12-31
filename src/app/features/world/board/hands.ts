import { newId } from '../../../core/new-id';
import { simplified } from '../../../core/atlas/roads';
import { Area } from '../../../shared/geometry/area';
import { Place } from '../../../shared/geometry/grid';
import { stroke } from '../../../shared/geometry/strokes';
import { Action } from '../../../shared/scene/gestures';
import { measuresOf } from '../scene/measures';
import { WorldStage } from '../scene/world-stage';
import { World } from '../world';
import { type WorldBoard, TAP } from './world-board';

/** The most bends that the server takes, in each route. */
const MOST_BENDS = 60;

/** What the fingers do on the map of the world with each tool. */
export class Hands {
  constructor(
    private readonly board: WorldBoard,
    private readonly stage: WorldStage,
    private readonly world: World,
  ) {}

  /** What it does until it goes up. Without anything, it moves the map. */
  begin(at: Place, event: PointerEvent): Action | undefined {
    const { world } = this;
    const spot = this.board.spotAt(at);
    switch (world.tool()) {
      case 'pin':
        return spot ? this.carry(spot, at) : undefined;
      case 'route':
        return spot ? this.drawFrom(spot) : undefined;
      case 'lands':
        return world.map()?.explored ? this.rub(at, event) : undefined;
      default:
        return world.dm() && this.stage.isOnTheBanner(at) ? this.lead(at) : undefined;
    }
  }

  tap(at: Place): void {
    const { world, board } = this;
    const spot = board.spotAt(at);
    switch (world.tool()) {
      case 'pin':
        world.placing.set({ at: board.placeAt(at), place: spot });
        break;
      case 'route':
        world.road.set(spot ? undefined : this.stage.roadAt(at, 14));
        break;
      case 'look': {
        const road = spot ? undefined : this.stage.roadAt(at, 12);
        world.open.set(spot);
        world.road.set(road);
        board.showTip(road ? board.tipOf(road, at) : undefined);
      }
    }
  }

  forget(): void {
    this.board.carried.set(undefined);
    this.world.stroke.set(undefined);
    this.stage.sketch();
  }

  /** Takes a place somewhere else on the map. */
  private carry(id: string, from: Place): Action {
    const { board, world } = this;
    const map = world.map()!;
    const pin = map.pins.get(id)!;
    const start = board.placeAt(from);
    const to = (now: Place) => {
      const { x, y } = board.placeAt(now);
      return { x: pin.x + x - start.x, y: pin.y + y - start.y };
    };
    return {
      move: (now) => {
        if (Math.hypot(now.x - from.x, now.y - from.y) > TAP || board.carried()) {
          board.carried.set({ id, at: to(now) });
        }
      },
      end: (now) => {
        if (board.carried()) {
          void world.try(world.atlas.putPin(map.id, { ...pin, ...to(now) }));
        }
        board.carried.set(undefined);
      },
      cancel: () => board.carried.set(undefined),
    };
  }

  /** From a place, following the road with the finger, until another one. */
  private drawFrom(id: string): Action {
    const { board, world, stage } = this;
    const map = world.map()!;
    const pin = map.pins.get(id)!;
    const line: Place[] = [pin];
    const { square } = measuresOf(map);
    return {
      move: (now) => {
        const place = board.placeAt(now);
        const last = line[line.length - 1];
        if (Math.hypot(place.x - last.x, place.y - last.y) > square * 0.06) {
          line.push(place);
        }
        const over = board.spotAt(now);
        const end = over && over !== id ? map.pins.get(over) : undefined;
        stage.highlight(id, over);
        stage.sketch([...line, end ?? place]);
      },
      end: (now) => {
        const to = board.spotAt(now);
        stage.sketch();
        stage.highlight();
        if (to && to !== id) {
          this.trace(id, to, line);
        } else if (line.length > 6) {
          world.say('Una ruta tiene que acabar en otro lugar del mapa.');
        }
      },
      cancel: () => stage.sketch(),
    };
  }

  private trace(from: string, to: string, line: readonly Place[]): void {
    const { world } = this;
    const map = world.map()!;
    const { square } = measuresOf(map);
    // What is under the drawing of the place where it ends is not a part of the way.
    const end = map.pins.get(to)!;
    const way = line.filter(({ x, y }, i) => !i || Math.hypot(x - end.x, y - end.y) > square * 0.5);
    let bends = [...way, end];
    for (let most = square * 0.05; bends.length > MOST_BENDS || most < square * 0.09; most *= 1.6) {
      bends = simplified([...way, end], most);
    }
    const id = newId();
    const route = {
      ...{ id, from, to, surface: 'LAND' as const },
      bends: bends.slice(1, -1).flatMap(({ x, y }) => [Math.round(x), Math.round(y)]),
    };
    world.road.set(id);
    void world.try(world.atlas.putRoute(map.id, route));
  }

  /** The DM sees it at once, and the players when the finger is lifted. */
  private rub(at: Place, { altKey }: PointerEvent): Action {
    const { board, world } = this;
    const map = world.map()!;
    const reach = world.brush() * measuresOf(map).square;
    if (altKey) {
      world.opens.update((opens) => !opens);
    }
    let last = board.placeAt(at);
    let area = Area.none(board.mesh());
    const go = (to: Place) => {
      area = area.with(stroke(area.mesh, last, to, reach));
      last = to;
      world.stroke.set(area);
    };
    go(last);
    const over = () => {
      world.stroke.set(undefined);
      if (altKey) {
        world.opens.update((opens) => !opens);
      }
    };
    return {
      move: (now) => go(board.placeAt(now)),
      end: () => {
        void world.try(world.atlas.explore(map.id, area, world.opens()));
        over();
      },
      cancel: over,
    };
  }

  /** The DM takes the banner to somewhere else. If there is a way to that place, the group goes by it. */
  private lead(from: Place): Action {
    const { board, world, stage } = this;
    const map = world.map()!;
    let moved = false;
    return {
      move: (now) => {
        moved ||= Math.hypot(now.x - from.x, now.y - from.y) > TAP;
        if (moved) {
          stage.carryBanner(board.placeAt(now));
          stage.highlight(board.spotAt(now));
        }
      },
      end: (now) => {
        stage.carryBanner();
        stage.highlight();
        if (moved) {
          const place = board.spotAt(now);
          void world.try(
            place ? world.lead(place) : world.atlas.travel(map.id, { ...board.placeAt(now) }),
          );
        }
      },
      cancel: () => stage.carryBanner(),
    };
  }
}
