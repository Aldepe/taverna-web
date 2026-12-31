import { computed, inject, Injectable, signal } from '@angular/core';
import { CoverView, Mark, PinView } from '../../core/api/models';
import { Atlas, placesOf } from '../../core/atlas/atlas';
import { curve, findTrip, inDays, inKilometres, Road, Trip } from '../../core/atlas/roads';
import { explain } from '../../core/problems/problems';
import { Story } from '../../core/story/story';
import { Area } from '../../shared/geometry/area';
import { Place } from '../../shared/geometry/grid';

/** What a finger does on the map. Only the DM has more than one. */
export type Tool = 'look' | 'pin' | 'route' | 'lands';
/** What is open next to the tools. */
export type Panel = 'map' | 'new';

/** A place on the map, with what is known about it. */
export interface Spot {
  id: string;
  pin: PinView;
  cover: CoverView;
  /** The players do not see it, because of its page or because of the fog. */
  hidden: boolean;
}

/** A place that is being put on the map, or changed. */
export interface Placing {
  at: Place;
  /** Without one, it is a new one. */
  place?: string;
}

const TILTED = 'world-tilted';
const NOTICE = 5_000;

/** What whoever is looking at the maps of the world has open. */
@Injectable()
export class World {
  readonly atlas = inject(Atlas);
  readonly story = inject(Story);
  readonly dm = this.story.dm;

  /** The one that the address says. */
  readonly wanted = signal<string | undefined>(undefined);
  /** Without any in the address: the one where the group is, or the biggest one. */
  readonly map = computed(() => {
    const maps = this.atlas.maps();
    return (
      this.atlas.map(this.wanted() ?? '') ??
      maps.find(({ banner }) => banner) ??
      maps.find(({ place }) => !place) ??
      maps.at(0)
    );
  });
  /** The place that is open. */
  readonly open = signal<string | undefined>(undefined);
  readonly road = signal<string | undefined>(undefined);
  readonly tilted = signal(remembered());

  private readonly held = signal<Tool>('look');
  readonly tool = computed<Tool>(() => (this.dm() ? this.held() : 'look'));
  private readonly shown = signal<Panel | undefined>(undefined);
  readonly panel = computed(() => (this.dm() ? this.shown() : undefined));
  readonly placing = signal<Placing | undefined>(undefined);

  /** Uncovering the lands, or covering them again. */
  readonly opens = signal(true);
  /** How far the brush reaches, in squares. */
  readonly brush = signal(0.9);
  /** What is being uncovered or covered now. It is only sent when the finger is lifted. */
  readonly stroke = signal<Area | undefined>(undefined);

  readonly notice = signal('');
  private clock?: ReturnType<typeof setTimeout>;

  readonly spots = computed<readonly Spot[]>(() => {
    const [map, known] = [this.map(), this.story.known()];
    return [...(map?.pins.values() ?? [])].flatMap((pin) => {
      const cover = known.get(pin.place);
      if (!cover) {
        return [];
      }
      const readers = cover.backstage?.readers;
      const isUnderTheFog = map?.explored && !map.explored.has(pin.x, pin.y);
      const isUnknown = !!readers && !readers.everybody && !readers.players.length;
      return { id: pin.place, pin, cover, hidden: this.dm() && (isUnknown || !!isUnderTheFog) };
    });
  });
  readonly spot = computed(() => this.spots().find(({ id }) => id === this.open()));

  readonly roads = computed<readonly Road[]>(() => {
    const map = this.map();
    return [...(map?.routes.values() ?? [])].flatMap(({ id, from, to, bends, surface }) => {
      const [a, b] = [map?.pins.get(from), map?.pins.get(to)];
      return a && b ? { id, from, to, surface, line: curve([a, ...placesOf(bends), b]) } : [];
    });
  });

  /** By where the group would go to the place that is open, if there is a way. */
  readonly trip = computed(() => {
    const [from, to] = [this.map()?.banner?.place, this.open()];
    return from && to ? findTrip(this.roads(), from, to) : undefined;
  });

  use(tool: Tool): void {
    this.held.set(tool);
    this.shown.set(undefined);
    this.placing.set(undefined);
    this.road.set(undefined);
    if (tool !== 'look') {
      this.open.set(undefined);
    }
  }

  toggle(panel: Panel): void {
    const next = this.shown() === panel ? undefined : panel;
    this.use('look');
    this.open.set(undefined);
    this.shown.set(next);
  }

  close(): void {
    this.shown.set(undefined);
    this.placing.set(undefined);
  }

  tilt(): void {
    this.tilted.update((tilted) => !tilted);
    try {
      localStorage.setItem(TILTED, String(this.tilted()));
    } catch {
      // It lasts until the page is closed.
    }
  }

  nameOf(place: string): string {
    return this.story.known().get(place)?.title ?? '';
  }

  /** How long a way is, if somebody has said how big the map is, and how long it takes. */
  measure({ land, sea }: Pick<Trip, 'land' | 'sea'>, pace?: number): Measure | undefined {
    const map = this.map();
    if (!map?.kilometres) {
      return undefined;
    }
    const scale = map.kilometres / map.width;
    return {
      far: inKilometres((land + sea) * scale),
      time: inDays(land * scale, sea * scale, pace),
    };
  }

  /** The group goes to a place of this map: by the roads if they take there, and if not, straight. */
  lead(place: string): Promise<void> {
    const map = this.map()!;
    const from = map.banner?.place;
    const by = from ? findTrip(this.roads(), from, place)?.by : undefined;
    return this.atlas.travel(map.id, { place, by: [...(by ?? [])] });
  }

  /** Does it, and says it if the server does not want to. */
  async try(work: Promise<unknown>): Promise<boolean> {
    try {
      await work;
      return true;
    } catch (problem) {
      this.say(explain(problem));
      return false;
    }
  }

  say(text: string): void {
    this.notice.set(text);
    clearTimeout(this.clock);
    this.clock = setTimeout(() => this.notice.set(''), NOTICE);
  }
}

export interface Measure {
  far: string;
  time: string;
}

/** The drawing that somebody would choose for a place that is called like this. */
export function guessMark(name: string): Mark {
  const [found] = GUESSES.filter(([words]) => words.test(name.toLocaleLowerCase('es')));
  return found?.[1] ?? 'VILLAGE';
}

const GUESSES: readonly [RegExp, Mark][] = [
  [/\bfaro\b/, 'LIGHTHOUSE'],
  [/puerto|muelle|\bcabo\b|bah[ií]a|\bcala\b/, 'PORT'],
  [/cueva|gruta|caverna|guarida/, 'CAVE'],
  [/mina|cantera/, 'MINE'],
  [/ruina|umbra|tumba|cripta|necr[oó]polis/, 'RUINS'],
  [/templo|iglesia|ermita|monasterio|abad[ií]a|santuario|\bsan(ta|to)?\b/, 'TEMPLE'],
  [/torre|atalaya/, 'TOWER'],
  [/castillo|fortaleza|\bpaso\b|bastión|alc[aá]zar/, 'CASTLE'],
  [/posada|taberna|venta\b|mes[oó]n/, 'INN'],
  [/puente|vado/, 'BRIDGE'],
  [/campamento|acampada/, 'CAMP'],
  [/naufragio|pecio|barco/, 'WRECK'],
  [/bosque|mont(e|es|aña)|\bmar\b|sierra|valle|costa|desierto|reino|r[ií]o\b|isla/, 'REGION'],
  [/ciudad|villa|capital/, 'CITY'],
];

function remembered(): boolean {
  try {
    return localStorage.getItem(TILTED) === 'true';
  } catch {
    return false;
  }
}
