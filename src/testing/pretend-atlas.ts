import {
  BannerView,
  EditWorldMapRequest,
  ExploreRequest,
  LandsRequest,
  Mark,
  PinRequest,
  PinView,
  RouteRequest,
  RouteView,
  Surface,
  TravelRequest,
  WorldMapView,
} from '../app/core/api/models';
import { LiveMessage } from '../app/core/live/live';
import { Area, meshOver } from '../app/shared/geometry/area';
import { type Answered } from './pretend-story';

/** A map of the world as the DM has it, with everything on it. */
interface Whole {
  map: WorldMapView;
  pins: PinView[];
  routes: RouteView[];
  banner?: BannerView;
}

const GONE: Answered = { refused: { status: 404, reason: 'WORLD_MAP_NOT_FOUND' } };

export const pin = (place: string, x: number, y: number, mark: Mark, size = 2): PinView => ({
  ...{ place, x, y, mark, size, turn: 0 },
});

export const route = (
  id: string,
  [from, to]: [string, string],
  bends: number[] = [],
  surface: Surface = 'LAND',
): RouteView => ({ id, from, to, bends, surface });

/**
 * The maps of the world of the server, for the tests of the web. As with the real one, a player only gets the places that
 * they know and that are not under the fog. The rules have their own tests in the backend.
 */
export class PretendAtlas {
  readonly maps: Whole[] = [];
  tell: (message: LiveMessage) => void = () => undefined;
  /** Whether the image of each map has already been cut. */
  readonly cut = new Set<string>();
  private many = 0;

  constructor(
    private readonly dm: boolean,
    private readonly isKnown: (page: string) => boolean,
  ) {}

  with(
    id: string,
    name: string,
    { pins = [], routes = [], banner, ...more }: Partial<Omit<Whole, 'map'> & WorldMapView> = {},
  ): this {
    const map = { id, name, image: '1', width: 2400, height: 1500, shown: true, version: 0 };
    this.maps.push({ map: { ...map, ...more }, pins, routes, banner });
    return this;
  }

  answer(method: string, [id = '', part = '', key = '']: string[], body: unknown): Answered {
    if (!id) {
      return method === 'GET'
        ? { body: this.maps.flatMap((map) => this.seen(map) ?? []) }
        : this.add();
    }
    if (id === 'banner') {
      this.maps.forEach((map) => this.change(map, () => (map.banner = undefined)));
      return {};
    }
    const whole = this.maps.find(({ map }) => map.id === id);
    if (!whole) {
      return GONE;
    }
    const isGoing = method === 'DELETE';
    switch (part) {
      case '':
        return isGoing ? this.remove(whole) : this.edit(whole, body as EditWorldMapRequest);
      case 'pins':
        return this.change(whole, () => {
          whole.pins = whole.pins.filter(({ place }) => place !== key);
          if (!isGoing) {
            whole.pins.push({ ...(body as PinRequest), place: key });
          } else {
            whole.routes = whole.routes.filter(({ from, to }) => from !== key && to !== key);
          }
        });
      case 'routes':
        return this.change(whole, () => {
          whole.routes = whole.routes.filter((each) => each.id !== key);
          if (!isGoing) {
            whole.routes.push({ ...(body as RouteRequest), id: key });
          }
        });
      case 'banner':
        return this.travel(whole, body as TravelRequest);
      case 'pieces':
        this.cut.add(id);
        return {};
      default:
        return this.cover(method, whole, body as LandsRequest & ExploreRequest);
    }
  }

  private add(): Answered {
    const id = `map-${++this.many}`;
    this.with(id, 'Un mapa nuevo', { shown: false });
    this.say(this.maps.at(-1)!, []);
    return { body: { id } };
  }

  private remove(whole: Whole): Answered {
    this.maps.splice(this.maps.indexOf(whole), 1);
    this.tell({ type: 'WORLD_MAP_GONE', id: whole.map.id });
    return {};
  }

  private edit(whole: Whole, { version, ...about }: EditWorldMapRequest): Answered {
    if (version !== whole.map.version) {
      return { refused: { status: 409, reason: 'WORLD_MAP_CHANGED' } };
    }
    return this.change(whole, () => {
      whole.map = { ...whole.map, ...about, version: version + 1 };
    });
  }

  private travel(whole: Whole, { place, x = 0, y = 0, by = [] }: TravelRequest): Answered {
    const { map, pins, routes, banner } = whole;
    const there = pins.find((each) => each.place === place) ?? { x, y };
    const line = by.flatMap((id) => routes.find((each) => each.id === id)?.bends ?? []);
    const way = banner ? [banner.x, banner.y, ...line, there.x, there.y] : [there.x, there.y];
    const reach = map.lands?.reach ?? 0;
    const known = Area.where(meshOver(map), (ax, ay) =>
      way.some((_, i) => i % 2 === 0 && Math.hypot(way[i] - ax, way[i + 1] - ay) < reach),
    );
    return this.change(
      whole,
      () => {
        whole.banner = { x: there.x, y: there.y, place };
        this.explore(whole, (now) => now.with(known));
      },
      way,
    );
  }

  private cover(method: string, whole: Whole, body: LandsRequest & ExploreRequest): Answered {
    const { map } = whole;
    if (method === 'PUT' && !this.cut.has(map.id)) {
      return { refused: { status: 409, reason: 'WORLD_MAP_NOT_IN_PIECES' } };
    }
    return this.change(whole, () => {
      const mesh = meshOver(map);
      if (method === 'DELETE') {
        whole.map = { ...map, lands: undefined };
      } else if (method === 'PUT') {
        const known = map.lands?.known ?? Area.none(mesh).toText();
        whole.map = { ...map, lands: { cell: mesh.cell, known, reach: body.reach } };
      } else {
        const area = Area.read(mesh, body.area);
        this.explore(whole, (now) => (body.known ? now.with(area) : now.without(area)));
      }
    });
  }

  private explore(whole: Whole, how: (known: Area) => Area): void {
    const { map } = whole;
    if (map.lands) {
      const known = how(Area.read(meshOver(map), map.lands.known)).toText();
      whole.map = { ...map, lands: { ...map.lands, known } };
    }
  }

  private change(whole: Whole, how: () => void, way: number[] = []): Answered {
    const before = this.seen(whole);
    how();
    if (before || this.seen(whole)) {
      this.say(whole, way, before);
    }
    return {};
  }

  private say(whole: Whole, way: number[], before?: Whole): void {
    const now = this.seen(whole);
    if (!now) {
      this.tell({ type: 'WORLD_MAP_GONE', id: whole.map.id });
      return;
    }
    const { map, pins, routes, banner } = now;
    const places = new Set(pins.map(({ place }) => place));
    const ways = new Set(routes.map(({ id }) => id));
    this.tell({
      ...{ type: 'WORLD_MAP', id: map.id, map, pins, routes, banner, way },
      pinsGone: (before?.pins ?? []).map(({ place }) => place).filter((it) => !places.has(it)),
      routesGone: (before?.routes ?? []).map(({ id }) => id).filter((it) => !ways.has(it)),
      bannerGone: !!before?.banner && !banner,
    });
  }

  private seen({ map, pins, routes, banner }: Whole): Whole | undefined {
    if (this.dm) {
      return { map, pins: [...pins], routes: [...routes], banner };
    }
    if (!map.shown) {
      return undefined;
    }
    const known = map.lands && Area.read(meshOver(map), map.lands.known);
    const seen = pins.filter(
      ({ place, x, y }) => this.isKnown(place) && (known?.has(x, y) ?? true),
    );
    const has = (place?: string) => seen.some((each) => each.place === place);
    return {
      map: { ...map, lands: map.lands && { ...map.lands, reach: undefined }, version: 0 },
      pins: seen,
      routes: routes.filter(({ from, to }) => has(from) && has(to)),
      banner: banner && { ...banner, place: has(banner.place) ? banner.place : undefined },
    };
  }
}
