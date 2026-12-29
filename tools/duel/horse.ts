import { type Bone, clay, type Figure, type Part, type Piece, pullOf, rigid } from './figure.ts';
import { noise } from './noise.ts';
import { GOLD, LEATHER, RED, smooth } from './paint.ts';
import {
  ball,
  cut,
  egg,
  flat,
  frame,
  half,
  join,
  limb,
  meet,
  over,
  type Solid,
  turn,
  type Vec,
} from './solids.ts';

const HEAD: Vec = [1.06, 1.95, 0];
const head = frame(HEAD, -54, 1.08);

const SIDES = [
  ['R', 1],
  ['L', -1],
] as const;

const bones: Bone[] = [
  { name: 'pelvis', at: [-0.55, 1.3, 0] },
  { name: 'loin', parent: 'pelvis', at: [-0.24, 1.33, 0] },
  { name: 'back', parent: 'loin', at: [0.06, 1.31, 0] },
  { name: 'chest', parent: 'back', at: [0.32, 1.3, 0] },
  { name: 'neck1', parent: 'chest', at: [0.56, 1.36, 0] },
  { name: 'neck2', parent: 'neck1', at: [0.76, 1.55, 0] },
  { name: 'neck3', parent: 'neck2', at: [0.93, 1.75, 0] },
  { name: 'head', parent: 'neck3', at: HEAD },
  { name: 'jaw', parent: 'head', at: head.at(0.14, -0.11) },
  { name: 'dock', parent: 'pelvis', at: [-0.88, 1.43, 0] },
  ...SIDES.flatMap(([side, s]): Bone[] => [
    { name: `ear${side}`, parent: 'head', at: head.at(0.0, 0.01, 0.045 * s) },
    { name: `scapula${side}`, parent: 'chest', at: [0.44, 1.46, 0.12 * s] },
    { name: `humerus${side}`, parent: `scapula${side}`, at: [0.65, 1.12, 0.15 * s] },
    { name: `radius${side}`, parent: `humerus${side}`, at: [0.41, 0.94, 0.165 * s] },
    { name: `cannon${side}`, parent: `radius${side}`, at: [0.43, 0.5, 0.16 * s] },
    { name: `pastern${side}`, parent: `cannon${side}`, at: [0.42, 0.2, 0.16 * s] },
    { name: `hoof${side}`, parent: `pastern${side}`, at: [0.475, 0.09, 0.16 * s] },
    { name: `femur${side}`, parent: 'pelvis', at: [-0.58, 1.23, 0.13 * s] },
    { name: `tibia${side}`, parent: `femur${side}`, at: [-0.4, 0.94, 0.17 * s] },
    { name: `hock${side}`, parent: `tibia${side}`, at: [-0.76, 0.61, 0.155 * s] },
    { name: `pasternH${side}`, parent: `hock${side}`, at: [-0.74, 0.21, 0.155 * s] },
    { name: `hoofH${side}`, parent: `pasternH${side}`, at: [-0.685, 0.095, 0.155 * s] },
  ]),
];

/** How far each bone pulls at the joints. The trunk bends slowly and the legs do it at once. */
function softness(bone: string): number {
  if (/^(pelvis|loin|back|chest)$/.test(bone)) {
    return 0.09;
  }
  return /^(neck|femur|scapula|humerus)/.test(bone) ? 0.055 : 0.016;
}

const trunk: Piece[] = [
  { bone: 'back', soft: 0.1, solid: egg([0.08, 1.195, 0], [0.44, 0.335, 0.285]) },
  { bone: 'chest', soft: 0.14, solid: egg([0.38, 1.2, 0], [0.34, 0.355, 0.23]) },
  { bone: 'chest', soft: 0.1, solid: flat(limb([0.2, 1.46, 0], [0.4, 1.5, 0], 0.07, 0.085), 0.6) },
  { bone: 'chest', soft: 0.16, solid: ball([0.63, 1.16, 0], 0.15) },
  { bone: 'loin', soft: 0.14, solid: egg([-0.24, 1.25, 0], [0.34, 0.275, 0.26]) },
  { bone: 'pelvis', soft: 0.14, solid: egg([-0.55, 1.325, 0], [0.35, 0.245, 0.25]) },
  { bone: 'dock', soft: 0.06, solid: limb([-0.8, 1.45, 0], [-0.97, 1.36, 0], 0.055, 0.03) },
];

/** The outline of the neck: above from the withers to the poll, and below from the breast to the throat. */
const CREST: [number, number][] = [
  [0.36, 1.57],
  [0.52, 1.665],
  [0.68, 1.805],
  [0.84, 1.93],
  [0.98, 2.0],
  [1.075, 1.985],
];
const THROAT: [number, number][] = [
  [0.8, 1.13],
  [0.865, 1.31],
  [0.9, 1.45],
  [0.945, 1.575],
  [1.005, 1.68],
  [1.07, 1.745],
];
const THICKNESS = [0.16, 0.135, 0.112, 0.094, 0.083, 0.082];

const neck: Piece[] = CREST.slice(1).map((above, i): Piece => {
  const [a, b] = [i, i + 1].map((n) => {
    const [top, bottom] = [CREST[n], THROAT[n]];
    const middle: Vec = [(top[0] + bottom[0]) / 2, (top[1] + bottom[1]) / 2, 0];
    return { middle, radius: Math.hypot(top[0] - bottom[0], top[1] - bottom[1]) / 2 };
  });
  const width = (THICKNESS[i] + THICKNESS[i + 1]) / (a.radius + b.radius);
  const solid = flat(limb(a.middle, b.middle, a.radius, b.radius), width);
  return { bone: ['neck1', 'neck1', 'neck2', 'neck3', 'neck3'][i], soft: i ? 0.05 : 0.17, solid };
});

const skull: Piece[] = [
  { bone: 'head', soft: 0.07, solid: head.egg(0.09, -0.06, 0, [0.125, 0.1, 0.086]) },
  {
    bone: 'head',
    soft: 0.06,
    solid: flat(head.limb([0.16, -0.045, 0], [0.47, -0.064, 0], 0.079, 0.054), 0.78),
  },
  { bone: 'head', soft: 0.03, solid: head.egg(0.53, -0.08, 0, [0.075, 0.062, 0.055]) },
  {
    bone: 'jaw',
    soft: 0.045,
    solid: flat(head.limb([0.24, -0.165, 0], [0.48, -0.138, 0], 0.057, 0.036), 0.85),
  },
  { bone: 'jaw', soft: 0.02, solid: head.egg(0.522, -0.138, 0, [0.048, 0.031, 0.038]) },
  ...SIDES.flatMap(([side, s]): Piece[] => [
    // The round cheek, the bone under the eye, the brow and the rim of the nostril.
    {
      bone: 'head',
      soft: 0.05,
      solid: head.egg(0.2, -0.135, 0.036 * s, [0.12, 0.112, 0.045], -12),
    },
    {
      bone: 'head',
      soft: 0.05,
      solid: head.limb([0.24, -0.074, 0.05 * s], [0.38, -0.08, 0.036 * s], 0.02, 0.014),
    },
    {
      bone: 'head',
      soft: 0.025,
      solid: head.egg(0.172, -0.018, 0.062 * s, [0.045, 0.02, 0.022], -10),
    },
    {
      bone: 'head',
      soft: 0.014,
      solid: head.egg(0.545, -0.055, 0.04 * s, [0.036, 0.032, 0.022], 25),
    },
    { bone: `ear${side}`, soft: 0.018, solid: ear(s) },
  ]),
];

function ear(s: number): Solid {
  const root = head.at(0.0, 0.012, 0.045 * s);
  const tip: Vec = [root[0] + 0.045, root[1] + 0.16, root[2] + 0.03 * s];
  const middle: Vec = [
    (root[0] * 2 + tip[0]) / 3,
    (root[1] * 2 + tip[1]) / 3 + 0.01,
    (root[2] * 2 + tip[2]) / 3,
  ];
  const leaf = clay([
    { bone: '', soft: 0, solid: limb(root, middle, 0.022, 0.03) },
    { bone: '', soft: 0.02, solid: limb(middle, tip, 0.03, 0.004) },
  ]);
  // Hollow in front and a little outwards.
  const [fx, fy, fz] = [0.024, 0.0, 0.012 * s];
  return cut(
    0.008,
    leaf,
    limb(
      [middle[0] + fx, middle[1] - 0.03 + fy, middle[2] + fz],
      [tip[0] + fx * 0.5, tip[1] - 0.015, tip[2] + fz * 0.5],
      0.02,
      0.006,
    ),
  );
}

function foreleg([side, s]: readonly ['R' | 'L', 1 | -1]): Piece[] {
  const z = (depth: number) => depth * s;
  return [
    {
      bone: `scapula${side}`,
      soft: 0.09,
      solid: turn(
        egg([0.52, 1.28, z(0.135)], [0.13, 0.27, 0.085]),
        [0.52, 1.28, z(0.135)],
        [0, 0, 30],
      ),
    },
    { bone: `humerus${side}`, soft: 0.1, solid: ball([0.645, 1.12, z(0.115)], 0.09) },
    {
      bone: `humerus${side}`,
      soft: 0.08,
      solid: limb([0.62, 1.12, z(0.14)], [0.42, 0.97, z(0.16)], 0.105, 0.085),
    },
    // The triceps and the breast.
    {
      bone: `humerus${side}`,
      soft: 0.06,
      solid: turn(egg([0.36, 1.1, z(0.16)], [0.11, 0.17, 0.07]), [0.36, 1.1, z(0.16)], [0, 0, 18]),
    },
    { bone: 'chest', soft: 0.1, solid: egg([0.665, 1.06, z(0.07)], [0.085, 0.13, 0.07]) },
    {
      bone: `radius${side}`,
      soft: 0.05,
      solid: limb([0.415, 0.92, z(0.165)], [0.43, 0.58, z(0.16)], 0.088, 0.047),
    },
    { bone: `radius${side}`, soft: 0.04, solid: egg([0.452, 0.82, z(0.168)], [0.05, 0.12, 0.052]) },
    { bone: `cannon${side}`, soft: 0.03, solid: egg([0.435, 0.505, z(0.16)], [0.05, 0.06, 0.045]) },
    {
      bone: `cannon${side}`,
      soft: 0.03,
      solid: limb([0.432, 0.46, z(0.16)], [0.425, 0.24, z(0.16)], 0.034, 0.031),
    },
    {
      bone: `cannon${side}`,
      soft: 0.014,
      solid: limb([0.39, 0.47, z(0.16)], [0.392, 0.23, z(0.16)], 0.02, 0.018),
    },
    {
      bone: `pastern${side}`,
      soft: 0.03,
      solid: egg([0.415, 0.205, z(0.16)], [0.042, 0.045, 0.039]),
    },
    {
      bone: `pastern${side}`,
      soft: 0.025,
      solid: limb([0.425, 0.18, z(0.16)], [0.472, 0.095, z(0.16)], 0.031, 0.042),
    },
  ];
}

function hindleg([side, s]: readonly ['R' | 'L', 1 | -1]): Piece[] {
  const z = (depth: number) => depth * s;
  return [
    {
      bone: `femur${side}`,
      soft: 0.12,
      solid: turn(
        egg([-0.58, 1.15, z(0.115)], [0.25, 0.27, 0.12]),
        [-0.58, 1.15, z(0.115)],
        [0, 0, -12],
      ),
    },
    {
      bone: `femur${side}`,
      soft: 0.08,
      solid: limb([-0.52, 1.2, z(0.125)], [-0.4, 0.97, z(0.165)], 0.14, 0.09),
    },
    // The back of the thigh, down to the gaskin.
    {
      bone: `femur${side}`,
      soft: 0.09,
      solid: limb([-0.8, 1.25, z(0.1)], [-0.66, 0.92, z(0.14)], 0.115, 0.075),
    },
    {
      bone: `tibia${side}`,
      soft: 0.07,
      solid: limb([-0.42, 0.94, z(0.168)], [-0.72, 0.655, z(0.156)], 0.092, 0.046),
    },
    {
      bone: `tibia${side}`,
      soft: 0.05,
      solid: turn(
        egg([-0.57, 0.845, z(0.16)], [0.13, 0.06, 0.056]),
        [-0.57, 0.845, z(0.16)],
        [0, 0, 42],
      ),
    },
    {
      bone: `tibia${side}`,
      soft: 0.07,
      solid: limb([-0.66, 0.86, z(0.15)], [-0.8, 0.69, z(0.155)], 0.042, 0.024),
    },
    {
      bone: `hock${side}`,
      soft: 0.03,
      solid: egg([-0.755, 0.62, z(0.155)], [0.052, 0.066, 0.046]),
    },
    {
      bone: `hock${side}`,
      soft: 0.03,
      solid: limb([-0.775, 0.6, z(0.155)], [-0.815, 0.695, z(0.155)], 0.033, 0.024),
    },
    {
      bone: `hock${side}`,
      soft: 0.03,
      solid: limb([-0.752, 0.57, z(0.155)], [-0.735, 0.25, z(0.155)], 0.039, 0.034),
    },
    {
      bone: `hock${side}`,
      soft: 0.014,
      solid: limb([-0.795, 0.57, z(0.155)], [-0.77, 0.24, z(0.155)], 0.02, 0.018),
    },
    {
      bone: `pasternH${side}`,
      soft: 0.03,
      solid: egg([-0.745, 0.213, z(0.155)], [0.043, 0.046, 0.04]),
    },
    {
      bone: `pasternH${side}`,
      soft: 0.025,
      solid: limb([-0.735, 0.19, z(0.155)], [-0.688, 0.1, z(0.155)], 0.032, 0.042),
    },
  ];
}

const pieces = [...trunk, ...neck, ...SIDES.flatMap(foreleg), ...SIDES.flatMap(hindleg), ...skull];
const pull = pullOf(pieces, softness);

const eyeAt = (s: number) => head.at(0.178, -0.042, 0.0725 * s);
const skin = cut(
  0.012,
  clay(pieces),
  ...SIDES.map(([, s]) => ball(eyeAt(s), 0.021)),
  ...SIDES.map(([, s]) => head.egg(0.563, -0.05, 0.05 * s, [0.02, 0.015, 0.014], 30)),
  // The mouth, and the hollow between the two sides of the jaw.
  head.egg(0.575, -0.113, 0, [0.07, 0.008, 0.09], 4),
  flat(head.limb([0.2, -0.24, 0], [0.42, -0.19, 0], 0.045, 0.02), 0.5),
);

function coat(x: number, y: number, z: number): Vec {
  const [u] = head.seen(x, y, z);
  const muzzle = smooth(0.4, 0.56, u) * smooth(0.45, 0.62, x - 0.6);
  const legs = smooth(0.66, 0.36, y);
  const dapples =
    smooth(0.52, 0.68, noise(x * 13, y * 13, z * 13)) * smooth(0.75, 1.1, y) * smooth(0.3, -0.5, x);
  const shade =
    0.94 - 0.42 * muzzle - 0.4 * legs - 0.1 * dapples - 0.05 * noise(x * 5, y * 5, z * 5);
  const eye = Math.min(...SIDES.map(([, s]) => ball(eyeAt(s), 0.0)(x, y, z)));
  const dark = shade * (1 - 0.55 * smooth(0.036, 0.022, eye));
  return [dark, dark * (0.975 - 0.05 * muzzle), dark * (0.94 - 0.02 * muzzle)];
}

function hoof(bone: string, x: number, z: number): Part {
  const wall = meet(
    0.008,
    limb([x - 0.012, 0.13, z], [x + 0.03, -0.03, z], 0.038, 0.078),
    half([0, 0.004, 0], [0, -1, 0]),
    half([x, 0.098, z], [0.42, 1, 0]),
    half([x - 0.055, 0.05, z], [-1, 0.45, 0]),
  );
  return {
    solid: wall,
    pull: rigid(bone),
    surface: () => ({ color: [0.2, 0.17, 0.16], gloss: 0.5 }),
    cell: 0.0115,
    detail: 0.25,
    box: [
      [x - 0.12, -0.03, z - 0.12],
      [x + 0.14, 0.16, z + 0.12],
    ],
  };
}

/** Everything between two parallel planes, at a distance from the one that goes through a point. */
function band(through: Vec, normal: Vec, width: number): Solid {
  const side = half(through, normal);
  return (x, y, z) => Math.abs(side(x, y, z)) - width / 2;
}

/** The harness is cut out of a second skin, so it fits the horse and bends with it. */
function worn(thickness: number, where: Solid, more: Omit<Part, 'solid' | 'pull'>): Part {
  return { solid: meet(0.013, over(skin, thickness), where), pull, worn: skin, ...more };
}

const HEAD_BOX: Part['box'] = [
  [1.0, 1.2, -0.2],
  [1.62, 2.12, 0.2],
];
const nose = head.at(0.395, 0);
const along = head.at(1, 0).map((each, i) => each - HEAD[i]) as unknown as Vec;
const brow = head.at(0.085, 0);

// A cloth under the saddle, with a scalloped edge.
const hem = (x: number) =>
  1.0 + 0.045 * Math.abs(Math.sin((x + 0.36) * Math.PI * 5.2)) + 0.1 * smooth(0.1, -0.36, x);
const clothEdge: Solid = (x, y) =>
  Math.max(-0.36 - x, x - 0.42 - (y - 1.5) * 0.12, (hem(x) - y) * 0.8);
const saddleEdge: Solid = (x, y) => Math.hypot((x - 0.05) / 1.05, (y - 1.5) / 1.35) - 0.25;

const harness: Part[] = [
  worn(0.013, clothEdge, {
    surface: (x, y, z) => ({ ...RED, trim: clothEdge(x, y, z) + 0.032 }),
    cell: 0.0125,
    detail: 0.28,
    box: [
      [-0.4, 0.95, -0.36],
      [0.5, 1.64, 0.36],
    ],
  }),
  worn(0.034, saddleEdge, {
    surface: () => LEATHER,
    cell: 0.015,
    detail: 0.25,
    box: [
      [-0.3, 1.1, -0.36],
      [0.4, 1.7, 0.36],
    ],
  }),
  // The girth, the strap around the breast and the one around the rump.
  worn(
    0.02,
    meet(0.004, band([0.24, 1, 0], [1, 0, 0], 0.07), (x, y) => y - 1.3),
    {
      surface: () => LEATHER,
      cell: 0.012,
      detail: 0.25,
      box: [
        [0.16, 0.78, -0.36],
        [0.32, 1.34, 0.36],
      ],
    },
  ),
  worn(
    0.017,
    meet(0.004, band([0.55, 1.29, 0], [0.3, 1, 0], 0.05), (x) => 0.3 - x),
    {
      surface: () => RED,
      cell: 0.0125,
      detail: 0.3,
      box: [
        [0.27, 1.1, -0.34],
        [0.92, 1.45, 0.34],
      ],
    },
  ),
  worn(
    0.017,
    meet(0.004, band([-0.6, 1.3, 0], [-0.24, 1, 0], 0.05), (x) => x + 0.3),
    {
      surface: () => RED,
      cell: 0.0125,
      detail: 0.3,
      box: [
        [-1.0, 1.1, -0.34],
        [-0.27, 1.45, 0.34],
      ],
    },
  ),
  // The bridle.
  worn(0.009, join(0.001, band(nose, along, 0.026), band(brow, along, 0.024)), {
    surface: () => RED,
    cell: 0.0105,
    detail: 0.35,
    box: HEAD_BOX,
  }),
  ...SIDES.map(([, s]): Part =>
    worn(
      0.009,
      limb(head.at(0.07, -0.05, 0.08 * s), head.at(0.5, -0.108, 0.05 * s), 0.013, 0.013),
      {
        surface: () => RED,
        cell: 0.0105,
        detail: 0.35,
        box: HEAD_BOX,
      },
    ),
  ),
  {
    solid: join(
      0.004,
      ...SIDES.flatMap(([, s]) => [
        ball(head.at(0.5, -0.108, 0.058 * s), 0.021),
        ball(head.at(0.085, -0.052, 0.094 * s), 0.018),
        ball(head.at(0.395, -0.088, 0.066 * s), 0.014),
      ]),
      ball(head.at(0.085, 0.052, 0), 0.02),
    ),
    pull: rigid('head'),
    surface: () => GOLD,
    cell: 0.0085,
    detail: 0.3,
    box: HEAD_BOX,
  },
  // The pommel in front of the rider and the cantle behind.
  {
    solid: join(
      0.03,
      flat(limb([0.24, 1.6, 0], [0.31, 1.76, 0], 0.075, 0.045), 1.7),
      flat(limb([-0.17, 1.58, 0], [-0.25, 1.8, 0], 0.08, 0.05), 2.4),
    ),
    pull: rigid('back'),
    surface: (x, y) => ({ ...LEATHER, trim: y - (x > 0 ? 1.755 : 1.79) }),
    cell: 0.014,
    detail: 0.3,
    box: [
      [-0.36, 1.45, -0.26],
      [0.42, 1.9, 0.26],
    ],
  },
  {
    solid: join(0.002, ...[-0.2, -0.1, 0, 0.1, 0.2].map((z) => ball(breast(z), 0.027))),
    pull: (x, y, z) => pull(x, y, z),
    surface: () => GOLD,
    cell: 0.011,
    detail: 0.3,
    box: [
      [0.5, 1.05, -0.3],
      [1.0, 1.4, 0.3],
    ],
  },
];

/** A point of the strap of the breast, on the skin. */
function breast(z: number): Vec {
  const height = (x: number) => 1.26 - (x - 0.55) * 0.3;
  let x = 0.95;
  for (let round = 0; round < 40; round++) {
    x -= (skin(x, height(x), z) - 0.02) * 0.8;
  }
  return [x, height(x), z];
}

export const horse: Figure = {
  bones,
  box: [
    [-1.1, -0.03, -0.42],
    [1.6, 2.2, 0.42],
  ],
  parts: [
    {
      solid: skin,
      pull,
      surface: (x, y, z) => ({ color: coat(x, y, z), gloss: 0.35 }),
      cell: 0.0135,
      detail: 0.17,
    },
    ...SIDES.flatMap(([side, s]) => [
      hoof(`hoof${side}`, 0.485, 0.16 * s),
      hoof(`hoofH${side}`, -0.675, 0.155 * s),
    ]),
    ...harness,
    ...SIDES.map(([, s]): Part => ({
      solid: ball(eyeAt(s), 0.0195),
      pull: rigid('head'),
      surface: () => ({ color: [0.05, 0.03, 0.03], gloss: 1 }),
      cell: 0.006,
      detail: 0.5,
      box: [
        eyeAt(s).map((each) => each - 0.03) as unknown as Vec,
        eyeAt(s).map((each) => each + 0.03) as unknown as Vec,
      ],
    })),
  ],
};
