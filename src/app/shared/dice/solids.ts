import { Matrix4, Quaternion, Vector3 } from 'three';

/** The dice that can be bought in a shop. */
export type Sides = 4 | 6 | 8 | 10 | 12 | 20;
export const SIDES: readonly Sides[] = [4, 6, 8, 10, 12, 20];

export interface Die {
  sides: Sides;
  value: number;
  /** The one of a hundred sides is two of ten, and this one says the tens. */
  tens?: boolean;
  /** There was a better one, or a worse one. */
  dropped?: boolean;
}

export interface Face {
  points: Vector3[];
  at: Vector3;
  normal: Vector3;
  /** Where its number has the head. */
  up: Vector3;
  number: number;
}

export interface Solid {
  sides: Sides;
  corners: Vector3[];
  /** The corners of each face, by their place in the list. */
  hull: number[][];
  faces: Face[];
}

/** One of the ways in which a die can end: this number is up, and it is read from here. */
export interface Side {
  number: number;
  axis: Vector3;
  up: Vector3;
}

const PHI = (1 + Math.sqrt(5)) / 2;
const NEAR = 1e-3;
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const middleOf = (points: readonly Vector3[]) =>
  points.reduce((sum, point) => sum.add(point), at(0, 0, 0)).divideScalar(points.length);

const inTurns = (a: number, b: number, c: number) => [at(a, b, c), at(b, c, a), at(c, a, b)];
/** The same point in the eight corners of the space, once each. */
const mirrored = (points: readonly Vector3[]): Vector3[] =>
  points
    .flatMap(({ x, y, z }) =>
      [1, -1].flatMap((i) => [1, -1].flatMap((j) => [1, -1].map((k) => at(x * i, y * j, z * k)))),
    )
    .filter((one, i, all) => all.findIndex((other) => other.distanceTo(one) < NEAR) === i);

function cornersOf(sides: Sides): Vector3[] {
  switch (sides) {
    case 4:
      return [at(1, 1, 1), at(-1, -1, 1), at(-1, 1, -1), at(1, -1, -1)].map((point) =>
        point.setLength(1.22),
      );
    case 6:
      return mirrored([at(0.72, 0.72, 0.72)]);
    case 8:
      return mirrored(inTurns(1.12, 0, 0));
    case 10: {
      const cosine = Math.cos(Math.PI / 5);
      const height = (1.12 * (1 - cosine)) / (1 + cosine);
      const belt = Array.from({ length: 10 }, (_, i) => {
        const angle = (i * Math.PI) / 5;
        return at(Math.cos(angle) * 1.06, i % 2 ? -height : height, Math.sin(angle) * 1.06);
      });
      return [at(0, 1.12, 0), at(0, -1.12, 0), ...belt];
    }
    case 12:
      return mirrored([at(1, 1, 1), ...inTurns(0, 1 / PHI, PHI)]).map((point) =>
        point.setLength(1.12),
      );
    case 20:
      return mirrored(inTurns(0, 1, PHI)).map((point) => point.setLength(1.16));
  }
}

/** The faces of a body: each plane that leaves all the corners on one side. */
function hullOf(corners: readonly Vector3[]): number[][] {
  const found: number[][] = [];
  corners.forEach((one, a) =>
    corners.slice(a + 1).forEach((two, b) =>
      corners.slice(a + b + 2).forEach((three) => {
        const normal = two.clone().sub(one).cross(three.clone().sub(one)).normalize();
        const far = normal.dot(one);
        const out = far < 0 ? normal.negate() : normal;
        const distance = Math.abs(far);
        if (corners.some((point) => out.dot(point) > distance + NEAR)) {
          return;
        }
        const ids = corners.flatMap((point, i) =>
          Math.abs(out.dot(point) - distance) < NEAR ? [i] : [],
        );
        if (
          !found.some((face) => face.length === ids.length && face.every((i) => ids.includes(i)))
        ) {
          found.push(around(ids, corners, out));
        }
      }),
    ),
  );
  return found;
}

/** In the order in which somebody would go around the face. */
function around(ids: number[], corners: readonly Vector3[], normal: Vector3): number[] {
  const middle = middleOf(ids.map((i) => corners[i]));
  const x = corners[ids[0]].clone().sub(middle).normalize();
  const y = normal.clone().cross(x);
  const angle = (i: number) => {
    const point = corners[i].clone().sub(middle);
    return Math.atan2(point.dot(y), point.dot(x));
  };
  return ids.sort((one, other) => angle(one) - angle(other));
}

/** Of two opposite faces, one is here and the other one adds up to one more than the sides, as in the real ones. */
const NUMBERS: Record<Sides, readonly number[]> = {
  4: [],
  6: [1, 5, 4],
  8: [1, 6, 4, 7],
  10: [1, 7, 3, 9, 5],
  12: [1, 8, 3, 11, 6, 4],
  20: [20, 8, 14, 2, 17, 5, 12, 10, 18, 6],
};

function build(sides: Sides): Solid {
  const corners = cornersOf(sides);
  const hull = hullOf(corners);
  const faces: Face[] = hull.map((ids) => {
    const points = ids.map((i) => corners[i]);
    const middle = middleOf(points);
    const [one, two, three] = points;
    const normal = two.clone().sub(one).cross(three.clone().sub(one)).normalize();
    return { points, at: middle, normal, up: headOf(sides, points, middle), number: 0 };
  });
  const left = [...NUMBERS[sides]];
  for (const face of faces) {
    if (!face.number && left.length) {
      face.number = left.shift()!;
      const opposite = faces.reduce((far, other) =>
        other.normal.dot(face.normal) < far.normal.dot(face.normal) ? other : far,
      );
      opposite.number = sides + 1 - face.number;
    }
  }
  return { sides, corners, hull, faces };
}

function headOf(sides: Sides, points: readonly Vector3[], middle: Vector3): Vector3 {
  const top =
    sides === 10
      ? points.reduce((one, other) => (Math.abs(other.y) > Math.abs(one.y) ? other : one))
      : sides === 6
        ? middleOf(points.slice(0, 2))
        : points[0];
  return top.clone().sub(middle).normalize();
}

const known = new Map<Sides, Solid>();

export function solid(sides: Sides): Solid {
  const it = known.get(sides) ?? build(sides);
  known.set(sides, it);
  return it;
}

/** What says which number is up: a face, or in the pyramid one of its corners. */
export function sidesOf({ sides, corners, faces }: Solid): Side[] {
  if (sides !== 4) {
    return faces.map(({ number, normal, up }) => ({ number, axis: normal, up }));
  }
  return corners.map((corner, i) => {
    const axis = corner.clone().normalize();
    const other = corners[(i + 1) % corners.length];
    const up = other.clone().addScaledVector(axis, -other.dot(axis)).normalize();
    return { number: i + 1, axis, up };
  });
}

const basis = (axis: Vector3, up: Vector3) =>
  new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(up.clone().cross(axis), up, axis));

/** The turn that takes one side to the place of another. After it the die looks the same, only with other numbers. */
export const turnFrom = (one: Side, other: Side): Quaternion =>
  basis(other.axis, other.up).multiply(basis(one.axis, one.up).invert());

/** Whichever of them points more to a place. */
export function sideTowards(all: readonly Side[], turned: Quaternion, where: Vector3): Side {
  const towards = (side: Side) => side.axis.clone().applyQuaternion(turned).dot(where);
  return all.reduce((best, side) => (towards(side) > towards(best) ? side : best));
}

/** To show somebody its number: that side looks at them, and it is not upside down. */
export function facing(die: Die, towards: Vector3, up: Vector3): Quaternion {
  const side = sidesOf(solid(die.sides)).find(({ number }) => number === die.value)!;
  const own = basis(side.axis, side.up).invert();
  if (die.sides !== 4) {
    return basis(towards, up).multiply(own);
  }
  // A pyramid is read with the corner up, leaning a little to whoever looks at it.
  const axis = up.clone().multiplyScalar(0.94).addScaledVector(towards, 0.34).normalize();
  const head = towards.clone().multiplyScalar(-0.94).addScaledVector(up, 0.34).normalize();
  return basis(axis, head).multiply(own);
}

/** From what the server says to what can be seen rolling. The one of a hundred sides is two of them. */
export function asDice(
  dice: readonly { sides: number; value: number; dropped?: boolean }[],
): Die[] {
  return dice.flatMap(({ sides, value, dropped }): Die[] => {
    if (sides === 100) {
      const [tens, units] = [Math.floor(value / 10) % 10, value % 10];
      return [
        { sides: 10, value: tens || 10, tens: true, dropped },
        { sides: 10, value: units || 10, dropped },
      ];
    }
    return SIDES.includes(sides as Sides) ? [{ sides: sides as Sides, value, dropped }] : [];
  });
}
