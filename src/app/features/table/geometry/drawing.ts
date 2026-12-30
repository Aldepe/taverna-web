import { DrawingView, Thickness } from '../../../core/api/models';
import { Place } from '../../../shared/geometry/grid';

/** How wide a line is, and how high a letter, in squares. */
export const WIDTHS: Record<Thickness, number> = { FINE: 0.05, MEDIUM: 0.1, BROAD: 0.2 };
export const LETTERS: Record<Thickness, number> = { FINE: 0.45, MEDIUM: 0.75, BROAD: 1.2 };

/** The server accepts up to a thousand points, and nobody notices the difference with half of them. */
const MOST_POINTS = 500;

/** An x, its y, the next x... */
export const toPlaces = (numbers: readonly number[]): Place[] =>
  Array.from({ length: numbers.length >> 1 }, (_, i) => ({
    x: numbers[2 * i],
    y: numbers[2 * i + 1],
  }));

/** With one decimal there is enough, and the message is half as long. */
export const toNumbers = (places: readonly Place[]): number[] =>
  places.flatMap(({ x, y }) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);

/** Takes out the points that are nearly on the line between the others. */
export function simplified(places: readonly Place[], tolerance: number): Place[] {
  // Somebody can be scribbling for a minute, and looking at every point against all the others takes too long.
  const every = Math.ceil(places.length / (2 * MOST_POINTS));
  let kept = places.filter((_, i) => i % every === 0 || i === places.length - 1);
  do {
    kept = keepWhatTurns(kept, tolerance);
    tolerance *= 1.5;
  } while (kept.length > MOST_POINTS);
  return kept;
}

function keepWhatTurns(places: Place[], tolerance: number): Place[] {
  const kept = new Set([0, places.length - 1]);
  const parts: [number, number][] = [[0, places.length - 1]];
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [first, last] = part;
    let [farthest, most] = [0, tolerance];
    for (let i = first + 1; i < last; i++) {
      const far = toSegment(places[i], places[first], places[last]);
      if (far > most) {
        [farthest, most] = [i, far];
      }
    }
    if (farthest) {
      kept.add(farthest);
      parts.push([first, farthest], [farthest, last]);
    }
  }
  return places.filter((_, i) => kept.has(i));
}

/** The corners of what is drawn, in order. The closed ones end where they begin. */
export function outline({ kind, points }: Pick<DrawingView, 'kind' | 'points'>): Place[] {
  const places = toPlaces(points);
  const [a, b] = places;
  switch (kind) {
    case 'RECTANGLE':
      return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }, a];
    case 'POLYGON':
      return [...places, a];
    case 'CIRCLE': {
      const radius = Math.hypot(a.x - b.x, a.y - b.y);
      const start = Math.atan2(b.y - a.y, b.x - a.x);
      return Array.from({ length: 73 }, (_, i) => {
        const angle = start + (i / 72) * Math.PI * 2;
        return { x: a.x + Math.cos(angle) * radius, y: a.y + Math.sin(angle) * radius };
      });
    }
    default:
      return places;
  }
}

/** Whether a finger is over it. The reach is how badly it can aim, in pixels of the image. */
export function isOver(drawing: DrawingView, place: Place, square: number, reach: number): boolean {
  const places = toPlaces(drawing.points);
  if (drawing.kind === 'TEXT') {
    const high = LETTERS[drawing.thickness] * square;
    const wide = high * 0.55 * (drawing.words?.length ?? 1);
    return (
      Math.abs(place.x - places[0].x) < wide / 2 + reach &&
      Math.abs(place.y - places[0].y) < high * 0.7 + reach
    );
  }
  const line = outline(drawing);
  const near = (WIDTHS[drawing.thickness] * square) / 2 + reach;
  const touches = line.some((corner, i) => i > 0 && toSegment(place, line[i - 1], corner) <= near);
  return touches || (drawing.filled && isInside(place, line));
}

function toSegment({ x, y }: Place, a: Place, b: Place): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const long = dx * dx + dy * dy;
  const along = long ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / long)) : 0;
  return Math.hypot(x - a.x - dx * along, y - a.y - dy * along);
}

/** A line from here to far away crosses the edge an odd number of times. */
function isInside({ x, y }: Place, corners: readonly Place[]): boolean {
  return corners.reduce((inside, a, i) => {
    const b = corners[(i + 1) % corners.length];
    const crosses = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
    return crosses ? !inside : inside;
  }, false);
}
