import type { Sculpture } from './figure.ts';

const [FLOAT, BYTE, SIGNED, SHORT] = [5126, 5121, 5120, 5123];
const SIZE: Record<string, number> = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 };

interface Block {
  array: Float32Array | Uint8Array | Int8Array | Uint16Array;
  componentType: number;
  type: string;
  normalized?: boolean;
  min?: number[];
  max?: number[];
}

/** Writes some meshes with the same bones as a GLB, which any 3D program can open. */
export function glbOf(sculptures: Sculpture[]): Buffer {
  const { bones } = sculptures[0];
  const inverse = new Float32Array(bones.length * 16);
  bones.forEach(({ at }, i) => {
    inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -at[0], -at[1], -at[2], 1], i * 16);
  });
  const blocks: Block[] = [{ array: inverse, componentType: FLOAT, type: 'MAT4' }];
  const meshes = sculptures.map((sculpture) => {
    const first = blocks.length;
    blocks.push(...blocksOf(sculpture));
    const [POSITION, NORMAL, COLOR_0, _SURFACE, JOINTS_0, WEIGHTS_0, indices] = [
      0, 1, 2, 3, 4, 5, 6,
    ].map((i) => first + i);
    return {
      primitives: [
        { attributes: { POSITION, NORMAL, COLOR_0, _SURFACE, JOINTS_0, WEIGHTS_0 }, indices },
      ],
    };
  });
  const chunks: Buffer[] = [];
  let offset = 0;
  const bufferViews = blocks.map(({ array }) => {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    chunks.push(bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4));
    const view = { buffer: 0, byteOffset: offset, byteLength: bytes.length };
    offset += Math.ceil(bytes.length / 4) * 4;
    return view;
  });
  const numbers = new Map(bones.map(({ name }, i) => [name, i]));
  const json = {
    asset: { version: '2.0', generator: 'taverna-web/tools/duel' },
    scene: 0,
    scenes: [
      {
        nodes: [
          ...bones.flatMap(({ parent }, i) => (parent ? [] : [i])),
          ...meshes.map((_, i) => bones.length + i),
        ],
      },
    ],
    nodes: [
      ...bones.map(({ name, at, parent }) => {
        const from = parent ? bones[numbers.get(parent)!].at : [0, 0, 0];
        const children = bones.flatMap((bone, child) => (bone.parent === name ? [child] : []));
        const translation = at.map((each, axis) => each - from[axis]);
        return { name, translation, ...(children.length && { children }) };
      }),
      ...meshes.map((_, mesh) => ({ name: mesh ? 'sheets' : 'solids', mesh, skin: 0 })),
    ],
    skins: [{ joints: bones.map((_, i) => i), inverseBindMatrices: 0 }],
    meshes,
    accessors: blocks.map(({ array, ...accessor }, bufferView) => ({
      bufferView,
      count: array.length / SIZE[accessor.type],
      ...accessor,
    })),
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  const text = Buffer.from(JSON.stringify(json));
  const head = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
  const whole = Buffer.concat(chunks);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + head.length + 8 + whole.length, 8);
  header.writeUInt32LE(head.length, 12);
  header.write('JSON', 16);
  const second = Buffer.alloc(8);
  second.writeUInt32LE(whole.length, 0);
  second.write('BIN\0', 4);
  return Buffer.concat([header, head, second, whole]);
}

function blocksOf({
  positions,
  normals,
  colors,
  surfaces,
  joints,
  weights,
  indices,
}: Sculpture): Block[] {
  const points = positions.length / 3;
  if (points > 65535) {
    throw new Error(`Too many points for one mesh: ${points}`);
  }
  // One byte is enough for each side of a normal. The fourth one only fills the gap.
  const short = new Int8Array(points * 4);
  normals.forEach((each, i) => (short[Math.floor(i / 3) * 4 + (i % 3)] = Math.round(each * 127)));
  return [
    { array: positions, componentType: FLOAT, type: 'VEC3', ...limits(positions) },
    { array: short, componentType: SIGNED, type: 'VEC4', normalized: true },
    { array: colors, componentType: BYTE, type: 'VEC4', normalized: true },
    { array: surfaces, componentType: BYTE, type: 'VEC4', normalized: true },
    { array: joints, componentType: BYTE, type: 'VEC4' },
    { array: weights, componentType: BYTE, type: 'VEC4', normalized: true },
    { array: Uint16Array.from(indices), componentType: SHORT, type: 'SCALAR' },
  ];
}

function limits(positions: Float32Array): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((each, i) => {
    min[i % 3] = Math.min(min[i % 3], each);
    max[i % 3] = Math.max(max[i % 3], each);
  });
  return { min, max };
}
