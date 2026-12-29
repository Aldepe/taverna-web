import { MeshoptSimplifier } from 'meshoptimizer';
import type { Solid, Vec } from './solids.ts';

export interface Mesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

const BLOCK = 6;

/**
 * Finds the surface of a solid with "surface nets": one point in each small cube that the surface goes through, and a
 * square between every four neighbours. The empty space is skipped in big blocks.
 */
export function meshOf(solid: Solid, from: Vec, to: Vec, cell: number): Mesh {
  const [nx, ny, nz] = [0, 1, 2].map(
    (i) => (Math.ceil((to[i] - from[i]) / cell / BLOCK) + 1) * BLOCK,
  );
  const [sx, sy] = [nx + 1, (nx + 1) * (ny + 1)];
  const values = new Float32Array(sy * (nz + 1)).fill(NaN);
  const at = (i: number, j: number, k: number) => i + j * sx + k * sy;
  const blocks: Vec[] = [];
  const reach = cell * BLOCK * 0.87 * 1.5;
  for (let k = 0; k < nz; k += BLOCK) {
    for (let j = 0; j < ny; j += BLOCK) {
      for (let i = 0; i < nx; i += BLOCK) {
        const middle = [i, j, k].map((each, axis) => from[axis] + (each + BLOCK / 2) * cell);
        if (Math.abs(solid(middle[0], middle[1], middle[2])) < reach) {
          blocks.push([i, j, k]);
        }
      }
    }
  }
  for (const [bi, bj, bk] of blocks) {
    for (let k = bk; k <= bk + BLOCK; k++) {
      for (let j = bj; j <= bj + BLOCK; j++) {
        for (let i = bi; i <= bi + BLOCK; i++) {
          const index = at(i, j, k);
          if (Number.isNaN(values[index])) {
            values[index] = solid(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
          }
        }
      }
    }
  }

  const points: number[] = [];
  const pointIn = new Map<number, number>();
  const corners = Array.from({ length: 8 }, (_, c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = corners.flatMap((_, a) =>
    [1, 2, 4].filter((bit) => !(a & bit)).map((bit) => [a, a | bit]),
  );
  const inBlocks = (visit: (i: number, j: number, k: number) => void) => {
    for (const [bi, bj, bk] of blocks) {
      for (let k = bk; k < bk + BLOCK; k++) {
        for (let j = bj; j < bj + BLOCK; j++) {
          for (let i = bi; i < bi + BLOCK; i++) {
            visit(i, j, k);
          }
        }
      }
    }
  };
  inBlocks((i, j, k) => {
    const d = corners.map(([a, b, c]) => values[at(i + a, j + b, k + c)]);
    const sum = [0, 0, 0];
    let crossings = 0;
    for (const [a, b] of edges) {
      if (d[a] < 0 !== d[b] < 0) {
        const t = d[a] / (d[a] - d[b]);
        for (let axis = 0; axis < 3; axis++) {
          sum[axis] += corners[a][axis] + (corners[b][axis] - corners[a][axis]) * t;
        }
        crossings++;
      }
    }
    if (crossings) {
      pointIn.set(at(i, j, k), points.length / 3);
      points.push(
        from[0] + (i + sum[0] / crossings) * cell,
        from[1] + (j + sum[1] / crossings) * cell,
        from[2] + (k + sum[2] / crossings) * cell,
      );
    }
  });

  const faces: number[] = [];
  const steps = [1, sx, sy];
  inBlocks((i, j, k) => {
    const here = at(i, j, k);
    const inside = values[here] < 0;
    for (let axis = 0; axis < 3; axis++) {
      if (inside === values[here + steps[axis]] < 0) {
        continue;
      }
      const [u, v] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
      const square = [here, here - u, here - u - v, here - v].map((each) => pointIn.get(each));
      if (square.some((each) => each === undefined)) {
        continue;
      }
      const [a, b, c, d] = square as number[];
      faces.push(...(inside ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
  });

  const positions = Float32Array.from(points);
  const indices = Uint32Array.from(faces);
  settle(positions, solid, cell);
  for (let round = 0; round < 4; round++) {
    relax(positions, indices);
    settle(positions, solid, cell);
  }
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    normals.set(normalAt(solid, positions[i], positions[i + 1], positions[i + 2], cell * 0.2), i);
  }
  return { positions, normals, indices };
}

function normalAt(solid: Solid, x: number, y: number, z: number, step = 0.002): Vec {
  const dx = solid(x + step, y, z) - solid(x - step, y, z);
  const dy = solid(x, y + step, z) - solid(x, y - step, z);
  const dz = solid(x, y, z + step) - solid(x, y, z - step);
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return [dx / length, dy / length, dz / length];
}

/** Moves every point exactly to the surface. */
function settle(positions: Float32Array, solid: Solid, cell: number): void {
  for (let i = 0; i < positions.length; i += 3) {
    for (let round = 0; round < 2; round++) {
      const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
      const distance = Math.max(-cell, Math.min(cell, solid(x, y, z)));
      const [nx, ny, nz] = normalAt(solid, x, y, z, cell * 0.2);
      positions[i] -= nx * distance;
      positions[i + 1] -= ny * distance;
      positions[i + 2] -= nz * distance;
    }
  }
}

/** Moves every point towards the middle of its neighbours, so that the triangles have similar sizes. */
function relax(positions: Float32Array, indices: Uint32Array): void {
  const sum = new Float32Array(positions.length);
  const count = new Uint16Array(positions.length / 3);
  for (let i = 0; i < indices.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const from = indices[i + a];
      const to = indices[i + ((a + 1) % 3)];
      for (let axis = 0; axis < 3; axis++) {
        sum[from * 3 + axis] += positions[to * 3 + axis];
        sum[to * 3 + axis] += positions[from * 3 + axis];
      }
      count[from]++;
      count[to]++;
    }
  }
  for (let i = 0; i < positions.length; i++) {
    const neighbours = count[Math.floor(i / 3)];
    if (neighbours) {
      positions[i] += (sum[i] / neighbours - positions[i]) * 0.5;
    }
  }
}

/**
 * Takes out the triangles that nobody would miss: a flat place needs fewer than an ear. What is drawn on each point
 * counts too, because the lines of a drawing also need points.
 */
export function simplified(
  { positions, normals, indices }: Mesh,
  drawing: Vec[],
  detail: number,
): Mesh {
  const attributes = new Float32Array(positions.length * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    attributes.set(normals.subarray(i * 3, i * 3 + 3), i * 6);
    attributes.set(drawing[i], i * 6 + 3);
  }
  const target = Math.floor((indices.length * detail) / 3) * 3;
  const weights = [0.5, 0.5, 0.5, 0.6, 0.6, 1.6];
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(
    indices,
    positions,
    3,
    attributes,
    6,
    weights,
    null,
    target,
    0.008,
    ['ErrorAbsolute'],
  );
  return picked({ positions, normals, indices }, kept);
}

/** The same mesh with only some of its triangles, and without the points that nobody uses any more. */
export function picked({ positions, normals }: Mesh, triangles: ArrayLike<number>): Mesh {
  const used = [...new Set(Array.from(triangles))];
  const place = new Map(used.map((point, i) => [point, i]));
  const pick = (from: Float32Array) =>
    Float32Array.from(used.flatMap((point) => [...from.subarray(point * 3, point * 3 + 3)]));
  return {
    positions: pick(positions),
    normals: pick(normals),
    indices: Uint32Array.from(triangles, (point) => place.get(point)!),
  };
}
