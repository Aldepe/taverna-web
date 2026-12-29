import { MeshoptSimplifier } from 'meshoptimizer';
import { type Mesh, meshOf, picked, simplified } from './mesh.ts';
import type { Sheet } from './sheets.ts';
import { softMin, type Solid, type Vec } from './solids.ts';

export interface Bone {
  name: string;
  parent?: string;
  at: Vec;
}

/** A piece of clay stuck to a bone. */
export interface Piece {
  bone: string;
  solid: Solid;
  /** How far the joint with the pieces before it is smoothed. */
  soft: number;
}

/** How much each bone pulls from a point. */
export type Pull = (x: number, y: number, z: number) => [bone: string, amount: number][];

export interface Surface {
  color: Vec;
  /** From 0, like cloth, to 1, like a mirror. */
  gloss?: number;
  metal?: number;
  /** How far inside the golden trimming a point is, in metres. Outside of it the distance is negative. */
  trim?: number;
}

export interface Part {
  solid: Solid;
  pull: Pull;
  surface: (x: number, y: number, z: number, normal: Vec) => Surface;
  /** The size of the grid, and how much of it is kept afterwards. */
  cell: number;
  detail: number;
  box?: [from: Vec, to: Vec];
  /** What it is worn over. Whatever ends up inside is never seen, so it is taken out. */
  worn?: Solid;
}

/** The distances to the trimming are kept up to this far, in metres. */
const TRIM = 0.06;

export interface Figure {
  bones: Bone[];
  parts: Part[];
  sheets?: Sheet[];
  box: [from: Vec, to: Vec];
}

/** Joins all the pieces, in order. */
export function clay(pieces: Piece[]): Solid {
  const near = nearby(pieces, ({ soft }) => soft);
  return (x, y, z) => {
    const some = near(x, y, z);
    let d = some[0].solid(x, y, z);
    for (let i = 1; i < some.length; i++) {
      d = softMin(d, some[i].solid(x, y, z), some[i].soft);
    }
    return d;
  };
}

/** Each point follows the bones whose clay is near, and the nearest one the most. */
export function pullOf(pieces: Piece[], softness: (bone: string) => number): Pull {
  const near = nearby(pieces, ({ bone }) => softness(bone) * 5);
  return (x, y, z) => {
    const distances = new Map<string, number>();
    for (const { bone, solid } of near(x, y, z)) {
      distances.set(bone, Math.min(distances.get(bone) ?? Infinity, solid(x, y, z)));
    }
    const nearest = Math.min(...distances.values());
    return [...distances].map(([bone, d]) => [bone, Math.exp((nearest - d) / softness(bone))]);
  };
}

const ROOM = 0.1;

/** Remembers for each small room of space which pieces can have something to do with it, and forgets about the rest. */
function nearby(pieces: Piece[], reach: (piece: Piece) => number) {
  const rooms = new Map<number, Piece[]>();
  return (x: number, y: number, z: number): Piece[] => {
    const [i, j, k] = [Math.floor(x / ROOM), Math.floor(y / ROOM), Math.floor(z / ROOM)];
    const key = i + 500 + (j + 500) * 1000 + (k + 500) * 1_000_000;
    let found = rooms.get(key);
    if (!found) {
      const middle = [i, j, k].map((each) => (each + 0.5) * ROOM);
      const distances = pieces.map(({ solid }) => solid(middle[0], middle[1], middle[2]));
      const limit = Math.min(...distances) + ROOM * 2.6;
      found = pieces.filter((piece, index) => distances[index] < limit + reach(piece));
      rooms.set(key, found);
    }
    return found;
  };
}

export function rigid(bone: string): Pull {
  return () => [[bone, 1]];
}

export interface Sculpture {
  bones: Bone[];
  positions: Float32Array;
  normals: Float32Array;
  colors: Uint8Array;
  /** Occlusion, gloss, metal and the distance to the trimming. */
  surfaces: Uint8Array;
  joints: Uint8Array;
  weights: Uint8Array;
  indices: Uint32Array;
}

const DIRECTIONS: Vec[] = [
  [0, 0, 1],
  ...[0, 1, 2, 3, 4].map((i): Vec => {
    const turn = (i / 5) * Math.PI * 2;
    return [Math.cos(turn) * 0.82, Math.sin(turn) * 0.82, 0.57];
  }),
];
const DISTANCES = [0.025, 0.06, 0.13, 0.28];

export async function sculpt({ bones, parts, box }: Figure): Promise<Sculpture> {
  await MeshoptSimplifier.ready;
  const whole: Solid = (x, y, z) => Math.min(...parts.map(({ solid }) => solid(x, y, z)));
  const meshes = parts.map((part) => {
    const [from, to] = part.box ?? box;
    const mesh = meshOf(part.solid, from, to, part.cell);
    const seen = part.worn ? visible(mesh, part.worn) : mesh;
    const drawing = pointsOf(seen).map(([at, normal]): Vec => {
      const { color, trim = -TRIM } = part.surface(...at, normal);
      return [color[0], color[2], Math.max(0, Math.min(1, 0.5 + trim / TRIM / 2))];
    });
    return simplified(seen, drawing, part.detail);
  });
  const total = meshes.reduce((sum, { positions }) => sum + positions.length / 3, 0);
  const result: Sculpture = {
    bones,
    positions: new Float32Array(total * 3),
    normals: new Float32Array(total * 3),
    colors: new Uint8Array(total * 4),
    surfaces: new Uint8Array(total * 4),
    joints: new Uint8Array(total * 4),
    weights: new Uint8Array(total * 4),
    indices: new Uint32Array(meshes.reduce((sum, { indices }) => sum + indices.length, 0)),
  };
  if (process.env['PARTS']) {
    console.log(meshes.map(({ positions }) => positions.length / 3).join(' '));
  }
  let point = 0;
  let index = 0;
  meshes.forEach((mesh, i) => {
    result.indices.set(
      mesh.indices.map((each) => each + point),
      index,
    );
    dress(mesh, parts[i], whole, result, point);
    point += mesh.positions.length / 3;
    index += mesh.indices.length;
  });
  return result;
}

function pointsOf({ positions, normals }: Mesh): [at: Vec, normal: Vec][] {
  const read = (from: Float32Array, i: number) => [from[i], from[i + 1], from[i + 2]] as const;
  return Array.from({ length: positions.length / 3 }, (_, i) => [
    read(positions, i * 3),
    read(normals, i * 3),
  ]);
}

function visible(mesh: Mesh, inside: Solid): Mesh {
  const { positions, indices } = mesh;
  const hidden = (point: number) =>
    inside(positions[point * 3], positions[point * 3 + 1], positions[point * 3 + 2]) < -0.004;
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = [...indices.subarray(i, i + 3)];
    if (!triangle.every(hidden)) {
      kept.push(...triangle);
    }
  }
  return picked(mesh, kept);
}

function dress(mesh: Mesh, part: Part, whole: Solid, into: Sculpture, first: number): void {
  const numbers = new Map(into.bones.map(({ name }, i) => [name, i]));
  into.positions.set(mesh.positions, first * 3);
  into.normals.set(mesh.normals, first * 3);
  pointsOf(mesh).forEach(([[x, y, z], normal], i) => {
    const { color, gloss = 0.2, metal = 0, trim = -TRIM } = part.surface(x, y, z, normal);
    into.colors.set([...color.map((each) => clamp(each * 255)), 255], (first + i) * 4);
    into.surfaces.set(
      [openness(whole, x, y, z, normal), gloss, metal, 0.5 + trim / TRIM / 2].map((each) =>
        clamp(each * 255),
      ),
      (first + i) * 4,
    );
    const strongest = part
      .pull(x, y, z)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const sum = strongest.reduce((all, [, amount]) => all + amount, 0);
    const weights = strongest.map(([, amount]) => Math.round((amount / sum) * 255));
    weights[0] += 255 - weights.reduce((all, each) => all + each, 0);
    strongest.forEach(([bone], slot) => {
      const number = numbers.get(bone);
      if (number === undefined) {
        throw new Error(`There is no bone called ${bone}`);
      }
      into.joints[(first + i) * 4 + slot] = weights[slot] ? number : 0;
      into.weights[(first + i) * 4 + slot] = weights[slot];
    });
  });
}

/** How much light from all around gets to a point: 1 in the open and near 0 at the bottom of a hollow. */
function openness(whole: Solid, x: number, y: number, z: number, [nx, ny, nz]: Vec): number {
  // Two directions across the normal.
  const [ax, ay, az] = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let [ux, uy, uz] = [ay * nz - az * ny, az * nx - ax * nz, ax * ny - ay * nx];
  const length = Math.sqrt(ux * ux + uy * uy + uz * uz);
  [ux, uy, uz] = [ux / length, uy / length, uz / length];
  const [vx, vy, vz] = [ny * uz - nz * uy, nz * ux - nx * uz, nx * uy - ny * ux];
  let closed = 0;
  for (const [a, b, c] of DIRECTIONS) {
    const [dx, dy, dz] = [
      ux * a + vx * b + nx * c,
      uy * a + vy * b + ny * c,
      uz * a + vz * b + nz * c,
    ];
    for (const t of DISTANCES) {
      const free = whole(x + dx * t, y + dy * t, z + dz * t);
      closed += Math.max(0, 1 - free / (t * c)) / (DIRECTIONS.length * DISTANCES.length);
    }
  }
  return Math.max(0, 1 - closed * 1.25);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}
