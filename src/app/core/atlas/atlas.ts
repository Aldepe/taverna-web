import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Subject } from 'rxjs';
import { Api } from '../api/api';
import {
  addWorldMap,
  coverLands,
  cutWorldMap,
  deleteRoute,
  deleteWorldMap,
  editWorldMap,
  exploreLands,
  getAtlas,
  putPin,
  putRoute,
  showMap,
  takeBannerAway,
  takePinOut,
  travel,
  uncoverLands,
} from '../api/functions';
import {
  AtlasMessage,
  BannerView,
  EditWorldMapRequest,
  PinView,
  RouteView,
  TravelRequest,
  WorldMapView,
} from '../api/models';
import { isAboutTheAtlas, Live, LiveMessage } from '../live/live';
import { reasonOf } from '../problems/problems';
import { Picture, Story } from '../story/story';
import { Area, meshOver } from '../../shared/geometry/area';
import { Place } from '../../shared/geometry/grid';
import { cutImage } from '../../shared/images/prepare-image';

/** A map of the world with what is on it, as whoever is looking knows it. */
export interface WorldMap extends WorldMapView {
  readonly pins: ReadonlyMap<string, PinView>;
  readonly routes: ReadonlyMap<string, RouteView>;
  /** Where the group is, if it is on this one. */
  readonly banner?: BannerView;
  /** The lands that are known. Without it, nothing covers the map. */
  readonly explored?: Area;
}

/** What can be changed of a map. The version goes by itself. */
export type WorldMapChange = Partial<Omit<EditWorldMapRequest, 'version'>>;

/** The group has gone along a way of a map. */
export interface Journey {
  map: string;
  way: readonly Place[];
}

/** The maps of the world of a campaign. A player only gets what they know of each one. */
@Injectable()
export class Atlas {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  readonly campaign = this.story.campaign;

  private readonly known = signal<ReadonlyMap<string, WorldMap> | undefined>(undefined);
  readonly ready = computed(() => !!this.known());
  /** In the order in which they arrived. */
  readonly maps = computed(() => [...(this.known()?.values() ?? [])]);
  /** Which part of an image has already been cut, from 0 to 1, while that is being done. */
  readonly cutting = signal<number | undefined>(undefined);
  /** For whoever draws the group on its way, and not only where it gets to. */
  readonly journeys = new Subject<Journey>();

  private heard?: AtlasMessage[];
  private loads = 0;

  constructor() {
    const live = inject(Live);
    live.messages.subscribe((message) => this.hear(message));
    live.inside.subscribe(() => void this.load());
    let names: string | undefined;
    effect(() => {
      // Somebody who gets to know a place can also see where it is from now on.
      const now = this.story.ready() ? this.story.acquaintances() : undefined;
      if (names !== undefined && now !== names) {
        void untracked(() => this.load());
      }
      names = now;
    });
  }

  map(id: string): WorldMap | undefined {
    return this.known()?.get(id);
  }

  /** The one of a place, to go into it. */
  mapOf(place: string): WorldMap | undefined {
    return this.maps().find((map) => map.place === place);
  }

  /** On which maps a place is. */
  where(place: string): WorldMap[] {
    return this.maps().filter(({ pins }) => pins.has(place));
  }

  // The maps

  /** Gives back the identifier of the new one. */
  async add(name: string, place: string | undefined, { image, small }: Picture): Promise<string> {
    const body = { map: { name, place }, image, small };
    const { id } = await this.api.invoke(addWorldMap, { campaign: this.campaign, body });
    return id;
  }

  edit(id: string, change: WorldMapChange): Promise<void> {
    const { name, place, kilometres, shown, version } = this.map(id)!;
    const body = { name, place, kilometres, shown, ...change, version };
    return this.api.invoke(editWorldMap, { ...this.at(id), body });
  }

  delete(id: string): Promise<void> {
    return this.api.invoke(deleteWorldMap, this.at(id));
  }

  // What is on them. The screen does not wait for the server.

  putPin(id: string, pin: PinView): Promise<void> {
    const { place, ...body } = pin;
    return this.do(
      id,
      ({ pins }) => ({ pins: withOne(pins, place, pin) }),
      () => this.api.invoke(putPin, { ...this.at(id), place, body }),
    );
  }

  takePinOut(id: string, place: string): Promise<void> {
    return this.do(
      id,
      ({ pins, routes }) => ({
        pins: without(pins, (_, key) => key === place),
        routes: without(routes, ({ from, to }) => from === place || to === place),
      }),
      () => this.api.invoke(takePinOut, { ...this.at(id), place }),
    );
  }

  putRoute(id: string, route: RouteView): Promise<void> {
    const { id: name, ...body } = route;
    return this.do(
      id,
      ({ routes }) => ({ routes: withOne(routes, name, route) }),
      () => this.api.invoke(putRoute, { ...this.at(id), route: name, body }),
    );
  }

  deleteRoute(id: string, route: string): Promise<void> {
    return this.do(
      id,
      ({ routes }) => ({ routes: without(routes, (_, key) => key === route) }),
      () => this.api.invoke(deleteRoute, { ...this.at(id), route }),
    );
  }

  // The group

  travel(id: string, where: TravelRequest): Promise<void> {
    return this.api.invoke(travel, { ...this.at(id), body: where });
  }

  /** It is not on any map. */
  stop(): Promise<void> {
    return this.api.invoke(takeBannerAway, { campaign: this.campaign });
  }

  /** The battle map of a place is the one that everybody sees from now on, at the table. */
  putOnTheTable(battleMap: string): Promise<void> {
    const body = { map: battleMap };
    return this.api.invoke(showMap, { campaign: this.campaign, body });
  }

  // The lands that nobody knows
  /** The first time on each map, its image has to be cut in pieces before. */
  async cover(id: string, reach: number): Promise<void> {
    const cover = () => this.api.invoke(coverLands, { ...this.at(id), body: { reach } });
    try {
      await cover();
    } catch (problem) {
      if (reasonOf(problem) !== 'WORLD_MAP_NOT_IN_PIECES') {
        throw problem;
      }
      this.cutting.set(0);
      try {
        const { image } = this.map(id)!;
        const { pieces, sizes } = await cutImage(image, (part) => this.cutting.set(part));
        await this.api.invoke(cutWorldMap, { ...this.at(id), sizes, body: { pieces } });
      } finally {
        this.cutting.set(undefined);
      }
      await cover();
    }
  }

  uncover(id: string): Promise<void> {
    return this.api.invoke(uncoverLands, this.at(id));
  }

  explore(id: string, area: Area, known: boolean): Promise<void> {
    return this.do(
      id,
      ({ explored }) => ({ explored: known ? explored?.with(area) : explored?.without(area) }),
      () => this.api.invoke(exploreLands, { ...this.at(id), body: { area: area.toText(), known } }),
    );
  }

  private at(map: string) {
    return { campaign: this.campaign, map };
  }

  /** If the server does not want it, the map goes back to what the server has. */
  private async do(
    id: string,
    change: (map: WorldMap) => Partial<WorldMap>,
    ask: () => Promise<void>,
  ): Promise<void> {
    const map = this.map(id);
    if (map) {
      this.put({ ...map, ...change(map) });
    }
    try {
      await ask();
    } catch (problem) {
      void this.load();
      throw problem;
    }
  }

  // What the server says

  private put(map: WorldMap): void {
    this.known.update((maps) => new Map(maps).set(map.id, map));
  }

  private async load(): Promise<void> {
    const load = ++this.loads;
    const heard: AtlasMessage[] = (this.heard = this.heard ?? []);
    try {
      const maps = await this.api.invoke(getAtlas, { campaign: this.campaign });
      if (load === this.loads) {
        this.known.set(
          new Map(
            maps.map(({ map, pins, routes, banner }) => [
              map.id,
              {
                ...{ ...map, banner, explored: exploredOf(map) },
                pins: new Map(pins.map((pin) => [pin.place, pin])),
                routes: new Map(routes.map((route) => [route.id, route])),
              },
            ]),
          ),
        );
      }
    } catch {
      // The story already says that the server does not answer, and it asks again when it is back.
    }
    if (load === this.loads) {
      this.heard = undefined;
      heard.forEach((message) => this.understand(message));
    }
  }

  private hear(message: LiveMessage): void {
    if (!isAboutTheAtlas(message)) {
      return;
    }
    if (this.heard) {
      this.heard.push(message);
    } else {
      this.understand(message);
    }
  }

  private understand(message: AtlasMessage): void {
    if (message.type === 'WORLD_MAP_GONE') {
      this.known.update((maps) => without(maps ?? new Map(), (_, id) => id === message.id));
      return;
    }
    const old = this.map(message.id);
    const map = message.map ?? old;
    if (!map) {
      return;
    }
    const { pins, pinsGone, routes, routesGone, banner, bannerGone, way } = message;
    if (way.length > 2) {
      this.journeys.next({ map: map.id, way: placesOf(way) });
    }
    this.put({
      ...map,
      explored: message.map ? exploredOf(message.map) : old?.explored,
      banner: bannerGone ? undefined : (banner ?? old?.banner),
      pins: changed(old?.pins, pins, pinsGone, ({ place }) => place),
      routes: changed(old?.routes, routes, routesGone, ({ id }) => id),
    });
  }
}

/** The numbers go by pairs. */
export const placesOf = (numbers: readonly number[]): Place[] =>
  Array.from({ length: numbers.length / 2 }, (_, i) => ({
    x: numbers[2 * i],
    y: numbers[2 * i + 1],
  }));

const exploredOf = ({ lands, width, height }: WorldMapView) =>
  lands && Area.read(meshOver({ width, height }), lands.known);

const withOne = <T>(all: ReadonlyMap<string, T>, key: string, one: T) => new Map(all).set(key, one);

const without = <T>(all: ReadonlyMap<string, T>, isOut: (one: T, key: string) => boolean) =>
  new Map([...all].filter(([key, one]) => !isOut(one, key)));

function changed<T>(
  old: ReadonlyMap<string, T> = new Map(),
  news: readonly T[],
  gone: readonly string[],
  key: (one: T) => string,
): ReadonlyMap<string, T> {
  if (!news.length && !gone.length) {
    return old;
  }
  const now = new Map(old);
  gone.forEach((each) => now.delete(each));
  news.forEach((one) => now.set(key(one), one));
  return now;
}
