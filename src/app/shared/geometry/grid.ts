import { GridView } from '../../core/api/models';

/** A place on a map, in pixels of its image. */
export interface Place {
  x: number;
  y: number;
}

/** The rows of hexagons are closer than the hexagons of a row. */
const ROW = Math.sqrt(3) / 2;

/** The hexagons that make columns are the ones that make rows, lying down. */
const lying = ({ x, y }: Place): Place => ({ x: y, y: x });

/** Where a token of this size stays when somebody lets go of it here. */
export function snap(grid: GridView, place: Place, size: number): Place {
  if (grid.kind === 'HEX_COLUMNS') {
    return lying(snap({ ...grid, kind: 'HEX_ROWS', x: grid.y, y: grid.x }, lying(place), size));
  }
  if (grid.kind === 'HEX_ROWS') {
    const center = centerOf(grid, hexagonAt(grid, place));
    return isEven(size) ? nearest(cornersOf(grid, center), place) : center;
  }
  // A big one can have a line in the middle, and a tiny one shares the square with others.
  const unit = grid.size * Math.min(size, 1);
  const middle = isEven(size) ? 0 : 0.5;
  const fit = (value: number, start: number) =>
    (Math.round((value - start) / unit - middle) + middle) * unit + start;
  return { x: fit(place.x, grid.x), y: fit(place.y, grid.y) };
}

/** How many squares there are from one place to another. In D&D a diagonal counts as one. */
export function distance(grid: GridView, from: Place, to: Place): number {
  if (grid.kind === 'HEX_COLUMNS') {
    return distance({ ...grid, kind: 'HEX_ROWS', x: grid.y, y: grid.x }, lying(from), lying(to));
  }
  if (grid.kind === 'HEX_ROWS') {
    const [a, b] = [hexagonAt(grid, from), hexagonAt(grid, to)];
    const [q, r] = [a.q - b.q, a.r - b.r];
    return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  }
  return Math.round(Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y)) / grid.size);
}

/** The next square in some direction, for the keyboard. Each number is -1, 0 or 1. */
export function next(grid: GridView, from: Place, size: number, dx: number, dy: number): Place {
  if (grid.kind === 'HEX_COLUMNS') {
    return lying(
      next({ ...grid, kind: 'HEX_ROWS', x: grid.y, y: grid.x }, lying(from), size, dy, dx),
    );
  }
  if (grid.kind === 'HEX_ROWS' && dy) {
    // There is no hexagon straight above. One time it goes to one side and the next time to the other.
    const { r } = hexagonAt(grid, from);
    const side = r % 2 ? -0.5 : 0.5;
    const to = { x: from.x + side * grid.size, y: from.y + dy * ROW * grid.size };
    return snap(grid, to, size);
  }
  const step = grid.size * (grid.kind === 'SQUARE' ? Math.min(size, 1) : 1);
  return snap(grid, { x: from.x + dx * step, y: from.y + dy * step }, size);
}

/** Somebody who is already there. Without a size, they take up one square. */
export interface Taken extends Place {
  size?: number;
}

/** The nearest place where one of this size does not step on anybody, looking around in bigger and bigger rings. */
export function freePlace(grid: GridView, around: Place, taken: readonly Taken[], size = 1): Place {
  const isFree = (place: Place) =>
    taken.every((other) => {
      const [x, y] = [Math.abs(other.x - place.x), Math.abs(other.y - place.y)];
      const apart = grid.kind === 'SQUARE' ? Math.max(x, y) : Math.hypot(x, y);
      // Half of each one. A bit less, because hexagons do not fit as well as squares.
      const [half, otherHalf] = [Math.max(1, size) / 2, Math.max(1, other.size ?? 1) / 2];
      return apart > (half + otherHalf - 0.4) * grid.size;
    });
  for (let ring = 0; ring < 12; ring++) {
    for (let y = -ring; y <= ring; y++) {
      for (let x = -ring; x <= ring; x++) {
        const near = { x: around.x + x * grid.size, y: around.y + y * grid.size };
        const place = snap(grid, near, size);
        if (Math.max(Math.abs(x), Math.abs(y)) === ring && isFree(place)) {
          return place;
        }
      }
    }
  }
  return snap(grid, around, size);
}

/** The column and the row, counting from the corner of the map, for whoever listens to it. */
export function squareAt(grid: GridView, { x, y }: Place): { column: number; row: number } {
  const [wide, high] =
    grid.kind === 'HEX_ROWS'
      ? [grid.size, grid.size * ROW]
      : grid.kind === 'HEX_COLUMNS'
        ? [grid.size * ROW, grid.size]
        : [grid.size, grid.size];
  const count = (value: number, start: number, side: number) => {
    // A hexagon has its centre at the start, and not its corner.
    const corner = grid.kind === 'SQUARE' ? start : start - side / 2;
    return Math.floor((value - corner) / side) - Math.floor(-corner / side) + 1;
  };
  return { column: count(x, grid.x, wide), row: count(y, grid.y, high) };
}

/** Three squares by three, marked over the ones that the map already has printed, say how the grid is. */
export function gridFromMark(grid: GridView, from: Place, to: Place): GridView {
  const size = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) / 3;
  const corner = { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) };
  const start =
    grid.kind === 'SQUARE' ? corner : { x: corner.x + size / 2, y: corner.y + size / 2 };
  return { ...grid, size, x: start.x % size, y: start.y % size };
}

const isEven = (size: number) => size >= 1 && size % 2 === 0;

function hexagonAt(grid: GridView, place: Place): { q: number; r: number } {
  const r = (place.y - grid.y) / (grid.size * ROW);
  const q = (place.x - grid.x) / grid.size - r / 2;
  // The three numbers of a hexagon add up to nothing. The one that was rounded worst comes from the other two.
  const s = -q - r;
  const [near, far, other] = [Math.round(q), Math.round(r), Math.round(s)];
  const [dq, dr, ds] = [Math.abs(near - q), Math.abs(far - r), Math.abs(other - s)];
  if (dq > dr && dq > ds) {
    return { q: -far - other + 0, r: far };
  }
  return dr > ds ? { q: near, r: -near - other + 0 } : { q: near, r: far };
}

const centerOf = (grid: GridView, { q, r }: { q: number; r: number }): Place => ({
  x: grid.x + (q + r / 2) * grid.size,
  y: grid.y + r * ROW * grid.size,
});

function cornersOf(grid: GridView, { x, y }: Place): Place[] {
  const long = grid.size / Math.sqrt(3);
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    return { x: x + Math.cos(angle) * long, y: y + Math.sin(angle) * long };
  });
}

const nearest = (places: Place[], to: Place): Place =>
  places.reduce((best, each) => (far(each, to) < far(best, to) ? each : best));

const far = (a: Place, b: Place) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
