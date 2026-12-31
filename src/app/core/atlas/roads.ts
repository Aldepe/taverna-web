import { Surface } from '../api/models';
import { Place } from '../../shared/geometry/grid';

/** What the rules say that one travels in a day at each pace, in kilometres. By sea, what a sailing ship does. */
export const PACES = { slow: 27, normal: 36, fast: 45 };
const SAILING = 72;
/** And in an hour, for the short ways. */
const WALKING = 4.5;
const SAILING_AN_HOUR = 3;

/** A way between two places of a map. */
export interface Road {
  id: string;
  from: string;
  to: string;
  surface: Surface;
  /** All of its places, from one end to the other. */
  line: readonly Place[];
}

/** How to get somewhere: by which routes, and how long they are by land and by sea, in pixels of the map. */
export interface Trip {
  by: readonly string[];
  line: readonly Place[];
  land: number;
  sea: number;
}

/** A soft line that goes by all of these places. It has so many steps between each two of them. */
export function curve(places: readonly Place[], steps = 10): Place[] {
  if (places.length < 3) {
    return [...places];
  }
  const line: Place[] = [places[0]];
  for (let i = 0; i < places.length - 1; i++) {
    const [b, c] = [places[i], places[i + 1]];
    const [a, d] = [places[i - 1] ?? b, places[i + 2] ?? c];
    for (let step = 1; step <= steps; step++) {
      line.push(between(a, b, c, d, step / steps));
    }
  }
  return line;
}

/** The pull of the places before and after is shared, so that the line never makes a loop. */
function between(a: Place, b: Place, c: Place, d: Place, t: number): Place {
  const soft = (p: number, q: number, r: number, s: number) => {
    const [out, into] = [(r - p) / 4, (s - q) / 4];
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * q + (t3 - 2 * t2 + t) * out + (3 * t2 - 2 * t3) * r + (t3 - t2) * into
    );
  };
  return { x: soft(a.x, b.x, c.x, d.x), y: soft(a.y, b.y, c.y, d.y) };
}

export const lengthOf = (line: readonly Place[]): number =>
  line.slice(1).reduce((sum, to, i) => sum + Math.hypot(to.x - line[i].x, to.y - line[i].y), 0);

/** Fewer places that make the same line, or almost. Whoever draws a road with the finger leaves hundreds of them. */
export function simplified(places: readonly Place[], most: number): Place[] {
  if (places.length < 3) {
    return [...places];
  }
  const [first, last] = [places[0], places[places.length - 1]];
  let furthest = 0;
  let away = 0;
  places.forEach((place, i) => {
    const far = awayFromLine(place, first, last);
    if (far > away) {
      [furthest, away] = [i, far];
    }
  });
  if (away <= most) {
    return [first, last];
  }
  return [
    ...simplified(places.slice(0, furthest + 1), most).slice(0, -1),
    ...simplified(places.slice(furthest), most),
  ];
}

function awayFromLine({ x, y }: Place, from: Place, to: Place): number {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  return long
    ? Math.abs((to.x - from.x) * (from.y - y) - (from.x - x) * (to.y - from.y)) / long
    : Math.hypot(x - from.x, y - from.y);
}

/** The quickest way from a place to another one by the roads that there are. */
export function findTrip(roads: readonly Road[], from: string, to: string): Trip | undefined {
  const time = ({ surface, line }: Road) =>
    lengthOf(line) / (surface === 'SEA' ? SAILING : PACES.normal);
  const nearest = new Map<string, { time: number; road?: Road; before?: string }>([
    [from, { time: 0 }],
  ]);
  const left = new Set([from]);
  while (left.size) {
    const here = [...left].reduce((a, b) => (nearest.get(a)!.time <= nearest.get(b)!.time ? a : b));
    left.delete(here);
    if (here === to) {
      break;
    }
    for (const road of roads) {
      if (road.from !== here && road.to !== here) {
        continue;
      }
      const there = road.from === here ? road.to : road.from;
      const arrives = nearest.get(here)!.time + time(road);
      if (arrives < (nearest.get(there)?.time ?? Infinity)) {
        nearest.set(there, { time: arrives, road, before: here });
        left.add(there);
      }
    }
  }
  return nearest.has(to) && from !== to ? followed(nearest, to) : undefined;
}

function followed(
  nearest: ReadonlyMap<string, { road?: Road; before?: string }>,
  to: string,
): Trip {
  const by: string[] = [];
  let line: Place[] = [];
  const long = { LAND: 0, SEA: 0 };
  for (let here = to; ;) {
    const { road, before } = nearest.get(here)!;
    if (!road || !before) {
      return { by: by.reverse(), line, land: long.LAND, sea: long.SEA };
    }
    by.push(road.id);
    long[road.surface] += lengthOf(road.line);
    line = [...(road.to === here ? road.line : [...road.line].reverse()), ...line.slice(1)];
    here = before;
  }
}

const NUMBERS = new Intl.NumberFormat('es', { maximumFractionDigits: 0 });
const SMALL_NUMBERS = new Intl.NumberFormat('es', { maximumFractionDigits: 1 });

export const inKilometres = (many: number) =>
  `${(many < 10 ? SMALL_NUMBERS : NUMBERS).format(many)} km`;

/** How long it takes to go by land and by sea, in words. */
export function inDays(land: number, sea = 0, pace = PACES.normal): string {
  const days = land / pace + sea / SAILING;
  if (days < 1) {
    const hours = Math.round(land / ((WALKING * pace) / PACES.normal) + sea / SAILING_AN_HOUR);
    return hours < 1 ? 'menos de una hora' : hours === 1 ? '1 hora' : `${hours} horas`;
  }
  const halves = Math.round(days * 2);
  const whole = Math.floor(halves / 2);
  return `${whole === 1 ? '1 día' : `${NUMBERS.format(whole)} días`}${halves % 2 ? ' y medio' : ''}`;
}
