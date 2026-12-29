import type { Bone, Sculpture } from './figure.ts';
import type { Vec } from './solids.ts';

/** A line that follows some bones. */
export type Edge = { at: Vec; bone: string }[];

/** A thin skin stretched between two edges. */
export interface Sheet {
  edges: [Edge, Edge];
  across: number;
  along: number;
  color: Vec;
  /** How deep the curve is that the free side makes between the two edges. */
  notch: number;
}

/**
 * Besides the shape, each point keeps where it is in its sheet: across, along and how much the air can swell it there.
 */
export function stretched(bones: Bone[], sheets: Sheet[]): Sculpture {
  const positions: number[] = [];
  const surfaces: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const indices: number[] = [];
  const numbers = new Map(bones.map(({ name }, i) => [name, i]));
  for (const { edges, across, along, notch } of sheets) {
    const first = positions.length / 3;
    for (let j = 0; j <= along; j++) {
      for (let i = 0; i <= across; i++) {
        const u = i / across;
        const v = (j / along) * (1 - notch * Math.sin(Math.PI * u) ** 0.8);
        const [a, b] = edges.map((edge) => pointOf(edge, v));
        positions.push(...[0, 1, 2].map((axis) => a.at[axis] * (1 - u) + b.at[axis] * u));
        const swell = Math.sin(Math.PI * u) * Math.min(1, (j / along) * 2.5);
        surfaces.push(
          ...[u, j / along, swell, notch ? 1 : 0].map((each) => Math.round(each * 255)),
        );
        const pulls = new Map<string, number>();
        for (const { pull, share } of [
          { pull: a.pull, share: 1 - u },
          { pull: b.pull, share: u },
        ]) {
          pull.forEach(([bone, amount]) =>
            pulls.set(bone, (pulls.get(bone) ?? 0) + amount * share),
          );
        }
        const four = [...pulls]
          .filter(([, amount]) => amount > 0)
          .sort((x, y) => y[1] - x[1])
          .slice(0, 4);
        const bytes = four.map(([, amount]) => Math.round(amount * 255));
        bytes[0] += 255 - bytes.reduce((sum, each) => sum + each, 0);
        for (let slot = 0; slot < 4; slot++) {
          joints.push(slot < four.length ? numbers.get(four[slot][0])! : 0);
          weights.push(bytes[slot] ?? 0);
        }
        if (i < across && j < along) {
          const here = first + j * (across + 1) + i;
          const next = here + across + 1;
          indices.push(here, here + 1, next, next, here + 1, next + 1);
        }
      }
    }
  }
  const count = positions.length / 3;
  return {
    bones,
    positions: Float32Array.from(positions),
    normals: upwards(positions, indices),
    colors: Uint8Array.from({ length: count * 4 }, (_, i) =>
      Math.round([...sheets[0].color, 1][i % 4] * 255),
    ),
    surfaces: Uint8Array.from(surfaces),
    joints: Uint8Array.from(joints),
    weights: Uint8Array.from(weights),
    indices: Uint32Array.from(indices),
  };
}

function pointOf(edge: Edge, v: number): { at: Vec; pull: [bone: string, amount: number][] } {
  const lengths = edge
    .slice(1)
    .map(({ at }, i) => Math.hypot(...at.map((each, axis) => each - edge[i].at[axis])));
  let left = v * lengths.reduce((sum, each) => sum + each, 0);
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) {
    left -= lengths[i++];
  }
  const t = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
  const [a, b] = [edge[i], edge[i + 1]];
  // Near a joint both bones pull, so that the skin does not break there.
  const share = a.bone === b.bone ? 0 : Math.max(0, (t - 0.75) / 0.5);
  return {
    at: [0, 1, 2].map((axis) => a.at[axis] + (b.at[axis] - a.at[axis]) * t) as unknown as Vec,
    pull: [
      [a.bone, 1 - share],
      [b.bone, share],
    ],
  };
}

function upwards(positions: number[], indices: number[]): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices
      .slice(i, i + 3)
      .map((point) => positions.slice(point * 3, point * 3 + 3));
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const sign = normal[1] < 0 ? -1 : 1;
    for (const point of indices.slice(i, i + 3)) {
      normal.forEach((each, axis) => (normals[point * 3 + axis] += each * sign));
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    // Where the two edges meet there is no side to look at, so there it looks up.
    normals.set(
      length ? [normals[i] / length, normals[i + 1] / length, normals[i + 2] / length] : [0, 1, 0],
      i,
    );
  }
  return normals;
}
