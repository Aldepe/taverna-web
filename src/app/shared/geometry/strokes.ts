import { Area } from './area';
import { Place } from './grid';

/** How far a place is from the nearest point of a line. */
export function awayFrom(from: Place, to: Place, { x, y }: Place): number {
  const [wide, high] = [to.x - from.x, to.y - from.y];
  const along = ((x - from.x) * wide + (y - from.y) * high) / (wide * wide + high * high || 1);
  const near = Math.min(1, Math.max(0, along));
  return Math.hypot(x - from.x - wide * near, y - from.y - high * near);
}

/** What a round brush touches when it goes from a place to another. */
export function stroke(mesh: Area['mesh'], from: Place, to: Place, reach: number): Area {
  return Area.where(mesh, (x, y) => awayFrom(from, to, { x, y }) <= reach, {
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
