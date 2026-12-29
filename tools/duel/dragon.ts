import { type Bone, clay, type Figure, type Part, type Piece, pullOf, rigid } from './figure.ts';
import type { Edge, Sheet } from './sheets.ts';
import { BLACK, RED, smooth } from './paint.ts';
import {
  ball,
  bent,
  cut,
  egg,
  flat,
  frame,
  join,
  limb,
  meet,
  over,
  type Solid,
  turn,
  type Vec,
} from './solids.ts';

const SIDES = [
  ['R', 1],
  ['L', -1],
] as const;

/** Flying straight, with the wings open to both sides and the mouth half open. */
const SPINE: [bone: string, x: number, y: number, radius: number][] = [
  ['tail8', -3.62, -0.06, 0.028],
  ['tail7', -3.24, -0.06, 0.043],
  ['tail6', -2.88, -0.06, 0.06],
  ['tail5', -2.53, -0.06, 0.08],
  ['tail4', -2.19, -0.055, 0.103],
  ['tail3', -1.86, -0.05, 0.13],
  ['tail2', -1.54, -0.04, 0.162],
  ['tail1', -1.23, -0.02, 0.205],
  ['hips', -0.8, 0.0, 0.27],
  ['waist', -0.32, 0.02, 0.31],
  ['chest', 0.2, 0.03, 0.36],
  ['neck1', 0.68, 0.14, 0.245],
  ['neck2', 0.94, 0.29, 0.195],
  ['neck3', 1.17, 0.46, 0.165],
  ['neck4', 1.39, 0.64, 0.145],
  ['neck5', 1.62, 0.81, 0.13],
  ['neck6', 1.86, 0.95, 0.12],
  ['head', 2.1, 1.05, 0.11],
];
const spine = new Map(SPINE.map(([bone, x, y]): [string, Vec] => [bone, [x, y, 0]]));
const SKULL = spine.get('head')!;
const head = frame(SKULL, -8, 1.12);
const HINGE = head.at(0.05, -0.07);
const jaw = frame(HINGE, -8 - 26, 1.12);

const joints = (s: number) => ({
  shoulder: [0.4, -0.16, 0.27 * s] as Vec,
  elbow: [0.22, -0.52, 0.41 * s] as Vec,
  wrist: [0.5, -0.8, 0.42 * s] as Vec,
  paw: [0.62, -0.88, 0.42 * s] as Vec,
  hip: [-0.78, -0.1, 0.24 * s] as Vec,
  knee: [-0.48, -0.5, 0.42 * s] as Vec,
  ankle: [-0.86, -0.82, 0.42 * s] as Vec,
  foot: [-0.76, -1.0, 0.42 * s] as Vec,
});

/** The wing seen from above: first the arm and then four fingers, each one with its joints. */
const wing = (s: number) => {
  const at = (x: number, y: number, z: number): Vec => [x, y, z * s];
  return {
    root: at(0.3, 0.27, 0.24),
    elbow: at(0.02, 0.36, 0.95),
    wrist: at(0.58, 0.4, 1.72),
    thumb: at(0.82, 0.42, 1.76),
    fingers: [
      [at(0.92, 0.4, 2.65), at(0.8, 0.39, 3.55), at(0.32, 0.38, 4.35)],
      [at(0.3, 0.4, 2.7), at(-0.16, 0.39, 3.45), at(-0.78, 0.38, 3.95)],
      [at(-0.06, 0.4, 2.42), at(-0.66, 0.39, 2.93), at(-1.3, 0.38, 3.12)],
      [at(-0.24, 0.39, 2.02), at(-0.9, 0.37, 2.2), at(-1.52, 0.34, 2.16)],
    ],
    flank: at(-0.95, 0.16, 0.2),
  };
};

const bones: Bone[] = [
  { name: 'waist', at: spine.get('waist')! },
  { name: 'chest', parent: 'waist', at: spine.get('chest')! },
  ...['neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'neck6', 'head'].map((name, i, all): Bone => ({
    name,
    parent: all[i - 1] ?? 'chest',
    at: spine.get(name)!,
  })),
  { name: 'jaw', parent: 'head', at: HINGE },
  { name: 'tongue', parent: 'jaw', at: jaw.at(0.14, 0.02) },
  { name: 'hips', parent: 'waist', at: spine.get('hips')! },
  ...['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7', 'tail8'].map(
    (name, i, all): Bone => ({
      name,
      parent: all[i - 1] ?? 'hips',
      at: spine.get(name)!,
    }),
  ),
  ...SIDES.flatMap(([side, s]): Bone[] => {
    const { shoulder, elbow, wrist, hip, knee, ankle } = joints(s);
    const { root, elbow: bend, wrist: hand, fingers } = wing(s);
    return [
      { name: `arm${side}`, parent: 'chest', at: shoulder },
      { name: `forearm${side}`, parent: `arm${side}`, at: elbow },
      { name: `paw${side}`, parent: `forearm${side}`, at: wrist },
      { name: `thigh${side}`, parent: 'hips', at: hip },
      { name: `shin${side}`, parent: `thigh${side}`, at: knee },
      { name: `foot${side}`, parent: `shin${side}`, at: ankle },
      { name: `wing${side}`, parent: 'chest', at: root },
      { name: `ulna${side}`, parent: `wing${side}`, at: bend },
      { name: `hand${side}`, parent: `ulna${side}`, at: hand },
      ...fingers.flatMap(([first, second], i): Bone[] => [
        { name: `finger${i}a${side}`, parent: `hand${side}`, at: hand },
        { name: `finger${i}b${side}`, parent: `finger${i}a${side}`, at: first },
        { name: `finger${i}c${side}`, parent: `finger${i}b${side}`, at: second },
      ]),
    ];
  }),
];

const back: Piece[] = SPINE.slice(1).map(([bone, x, y, radius], i): Piece => {
  const [before, px, py, pr] = SPINE[i];
  const owner = /tail|hips/.test(bone) ? bone : before;
  return { bone: owner, soft: 0.05, solid: limb([px, py, 0], [x, y, 0], pr, radius) };
});
const trunk: Piece[] = [
  { bone: 'chest', soft: 0.12, solid: egg([0.33, -0.01, 0], [0.5, 0.42, 0.335]) },
  { bone: 'chest', soft: 0.1, solid: flat(limb([0.55, -0.18, 0], [0.0, -0.3, 0], 0.2, 0.13), 0.8) },
  { bone: 'waist', soft: 0.14, solid: egg([-0.26, -0.03, 0], [0.52, 0.32, 0.285]) },
  { bone: 'hips', soft: 0.14, solid: egg([-0.8, 0.0, 0], [0.4, 0.27, 0.265]) },
];

const skull: Piece[] = [
  { bone: 'head', soft: 0.06, solid: head.egg(0.07, 0.025, 0, [0.16, 0.108, 0.108]) },
  { bone: 'head', soft: 0.06, solid: head.limb([0.15, 0.015, 0], [0.5, -0.012, 0], 0.084, 0.05) },
  { bone: 'head', soft: 0.03, solid: head.egg(0.525, 0.004, 0, [0.058, 0.046, 0.056]) },
  {
    bone: 'jaw',
    soft: 0.03,
    solid: flat(jaw.limb([0.08, -0.018, 0], [0.45, -0.004, 0], 0.045, 0.026), 1.3),
  },
  { bone: 'jaw', soft: 0.02, solid: jaw.limb([0.44, -0.02, 0], [0.42, -0.1, 0], 0.018, 0.003) },
  { bone: 'jaw', soft: 0.02, solid: jaw.limb([0.32, -0.035, 0], [0.28, -0.1, 0], 0.018, 0.003) },
  ...SIDES.flatMap(([, s]): Piece[] => [
    {
      bone: 'head',
      soft: 0.03,
      solid: head.limb([0.06, 0.1, 0.07 * s], [0.25, 0.076, 0.056 * s], 0.03, 0.018),
    },
    { bone: 'head', soft: 0.04, solid: head.egg(0.06, -0.035, 0.068 * s, [0.11, 0.065, 0.045]) },
    {
      bone: 'head',
      soft: 0.02,
      solid: head.limb([0.14, -0.048, 0.064 * s], [0.52, -0.046, 0.034 * s], 0.021, 0.016),
    },
    {
      bone: 'head',
      soft: 0.018,
      solid: head.egg(0.535, 0.036, 0.03 * s, [0.034, 0.022, 0.02], 18),
    },
    {
      bone: 'jaw',
      soft: 0.02,
      solid: jaw.limb([0.0, 0.0, 0.068 * s], [0.45, 0.004, 0.026 * s], 0.032, 0.02),
    },
  ]),
];

const limbs = SIDES.flatMap(([side, s]): Piece[] => {
  const { shoulder, elbow, wrist, paw, hip, knee, ankle, foot } = joints(s);
  const { root, elbow: bend, wrist: hand } = wing(s);
  const toes = (from: Vec, bone: string): Piece[] =>
    [-0.075, 0, 0.075].map((apart, i): Piece => ({
      bone,
      soft: 0.02,
      solid: limb(
        from,
        [from[0] + 0.1 - Math.abs(i - 1) * 0.02, from[1] - 0.035, from[2] + apart],
        0.034,
        0.025,
      ),
    }));
  return [
    { bone: `arm${side}`, soft: 0.12, solid: egg([0.38, -0.14, 0.25 * s], [0.18, 0.2, 0.12]) },
    { bone: `arm${side}`, soft: 0.07, solid: limb(shoulder, elbow, 0.13, 0.072) },
    { bone: `forearm${side}`, soft: 0.04, solid: limb(elbow, wrist, 0.075, 0.047) },
    { bone: `paw${side}`, soft: 0.04, solid: limb(wrist, paw, 0.047, 0.044) },
    ...toes(paw, `paw${side}`),
    {
      bone: `thigh${side}`,
      soft: 0.12,
      solid: turn(
        egg([-0.68, -0.22, 0.29 * s], [0.2, 0.29, 0.14]),
        [-0.68, -0.22, 0.29 * s],
        [0, 0, 35],
      ),
    },
    { bone: `thigh${side}`, soft: 0.07, solid: limb(hip, knee, 0.17, 0.095) },
    { bone: `shin${side}`, soft: 0.05, solid: limb(knee, ankle, 0.1, 0.048) },
    { bone: `foot${side}`, soft: 0.04, solid: limb(ankle, foot, 0.05, 0.047) },
    ...toes(foot, `foot${side}`),
    // The muscles that move the wing, and its arm.
    {
      bone: 'chest',
      soft: 0.14,
      solid: turn(egg([0.24, 0.2, 0.2 * s], [0.34, 0.15, 0.16]), [0.24, 0.2, 0.2 * s], [0, 0, 8]),
    },
    { bone: `wing${side}`, soft: 0.09, solid: limb(root, bend, 0.11, 0.062) },
    { bone: `ulna${side}`, soft: 0.04, solid: limb(bend, hand, 0.062, 0.042) },
    { bone: `ulna${side}`, soft: 0.03, solid: ball(bend, 0.066) },
  ];
});

const pieces = [...back, ...trunk, ...limbs, ...skull];
const pull = pullOf(pieces, (bone) => (/^(waist|chest|hips|tail|neck)/.test(bone) ? 0.06 : 0.028));
const eyeAt = (s: number) => head.at(0.185, 0.048, 0.07 * s);
const nostrils = SIDES.map(([, s]) => head.egg(0.555, 0.04, 0.043 * s, [0.03, 0.017, 0.02], 24));

/** How far along the body a point is and how much it looks down, to know where the belly begins. */
function around(x: number, y: number, z: number): { along: number; below: number; radius: number } {
  let best = { distance: Infinity, along: 0, below: 0, radius: 0.1 };
  for (let i = 1; i < SPINE.length; i++) {
    const [[, ax, ay, ar], [, bx, by, br]] = [SPINE[i - 1], SPINE[i]];
    const [dx, dy] = [bx - ax, by - ay];
    const length = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length ** 2));
    const [px, py] = [x - ax - dx * t, y - ay - dy * t];
    const distance = Math.hypot(px, py, z);
    if (distance < best.distance) {
      const up = (-px * dy + py * dx) / length;
      best = { distance, along: i + t, below: -up / (distance || 1), radius: ar + (br - ar) * t };
    }
  }
  return best;
}

const plates = (x: number, y: number, z: number): number => {
  const { along, below } = around(x, y, z);
  return (
    0.011 * smooth(0.66, 0.8, below) * smooth(0.12, 0.5, Math.abs(((along * 4.2) % 1) - 0.5) * 2)
  );
};
const rough = clay(pieces);
const skin = cut(
  0.012,
  (x, y, z) => rough(x, y, z) + (Math.abs(rough(x, y, z)) < 0.05 && x < 2.05 ? plates(x, y, z) : 0),
  ...SIDES.map(([, s]) => ball(eyeAt(s), 0.029)),
  ...nostrils,
);

const GREEN: Vec = [0.12, 0.36, 0.22];
const DARK: Vec = [0.05, 0.19, 0.14];
const IVORY: Vec = [0.86, 0.78, 0.6];
const mouth = join(
  0.02,
  head.limb([0.12, -0.065, 0], [0.5, -0.055, 0], 0.05, 0.035),
  jaw.limb([0.1, 0.035, 0], [0.44, 0.032, 0], 0.045, 0.026),
);

const hide: Part['surface'] = (x, y, z) => {
  const { below } = around(x, y, z);
  const leg = Math.min(
    ...SIDES.flatMap(([, s]) => {
      const { elbow, wrist, knee, ankle } = joints(s);
      const { root, elbow: bend, wrist: hand } = wing(s);
      return [
        limb(elbow, wrist, 0, 0.001),
        limb(knee, ankle, 0, 0.001),
        limb(root, bend, 0, 0.001),
        limb(bend, hand, 0, 0.001),
      ].map((each) => each(x, y, z));
    }),
  );
  if (mouth(x, y, z) < 0.012 && x > SKULL[0] + 0.12) {
    return { color: [0.5, 0.06, 0.07], gloss: 0.7 };
  }
  const top = smooth(0.25, -0.75, below);
  const hole = smooth(0.012, -0.004, Math.min(...nostrils.map((each) => each(x, y, z))));
  const color = [0, 1, 2].map(
    (i) => (GREEN[i] + (DARK[i] - GREEN[i]) * top) * (1 - 0.85 * hole),
  ) as unknown as Vec;
  const belly = (below - 0.62) * 0.2;
  return { color, gloss: 0.45, trim: leg < 0.13 ? Math.min(belly, -0.02) : belly };
};

const spike = (from: Vec, to: Vec, radius: number, end = 0.003): Solid =>
  limb(from, to, radius, end);

/** A row of thorns from the neck to the tail. */
const thorns = Array.from({ length: 40 }, (_, i) => {
  const place = 1 + (i / 39) * (SPINE.length - 1.35);
  const n = Math.min(Math.floor(place), SPINE.length - 1);
  const t = place - n;
  const [, ax, ay, ar] = SPINE[n - 1 < 0 ? 0 : n - 1];
  const [, bx, by, br] = SPINE[n];
  const [dx, dy] = [bx - ax, by - ay];
  const length = Math.hypot(dx, dy);
  const [nx, ny] = [-dy / length, dx / length];
  let [x, y] = [ax + dx * t + nx * 0.7, ay + dy * t + ny * 0.7];
  for (let round = 0; round < 24; round++) {
    const step = rough(x, y, 0);
    x -= nx * step * 0.9;
    y -= ny * step * 0.9;
  }
  const size = 0.045 + 0.105 * smooth(0, 0.45, (ar + br) / 2 / 0.3) * (n > 9 ? 1.05 : 0.9);
  const lean = -size * 0.75;
  return flat(
    spike(
      [x - nx * 0.02, y - ny * 0.02, 0],
      [x + nx * size + (dx / length) * lean, y + ny * size + (dy / length) * lean, 0],
      size * 0.36,
    ),
    0.36,
  );
});
const crest: Solid = clay(thorns.map((solid) => ({ bone: '', soft: 0.001, solid })));

const HEAD_BOX: Part['box'] = [
  [SKULL[0] - 0.62, SKULL[1] - 0.42, -0.34],
  [SKULL[0] + 0.76, SKULL[1] + 0.46, 0.34],
];
const bony = (
  solid: Solid,
  bone: string,
  box: Part['box'],
  cell = 0.0085,
  detail = 0.35,
): Part => ({
  solid,
  pull: rigid(bone),
  surface: () => ({ color: IVORY, gloss: 0.5 }),
  cell,
  detail,
  box,
});

const horns = join(
  0.004,
  ...SIDES.flatMap(([, s]) => [
    bent(
      head.at(0.03, 0.075, 0.055 * s),
      head.at(-0.14, 0.3, 0.12 * s),
      head.at(-0.47, 0.21, 0.13 * s),
      0.043,
      0.004,
    ),
    bent(
      head.at(-0.01, 0.0, 0.085 * s),
      head.at(-0.11, 0.0, 0.15 * s),
      head.at(-0.2, 0.07, 0.18 * s),
      0.029,
      0.003,
    ),
    bent(
      head.at(-0.02, -0.05, 0.08 * s),
      head.at(-0.1, -0.07, 0.14 * s),
      head.at(-0.17, -0.03, 0.17 * s),
      0.024,
      0.003,
    ),
  ]),
);
const upperTeeth = join(
  0.002,
  ...SIDES.flatMap(([, s]) =>
    [0.22, 0.275, 0.33, 0.385, 0.44, 0.49].map((u, i) => {
      const w = (0.066 - (u - 0.14) * 0.08) * s;
      const long = i === 5 ? 0.075 : 0.036 + 0.01 * (i % 2);
      return head.limb([u, -0.05, w], [u - 0.008, -0.055 - long, w * 0.95], 0.0125, 0.002);
    }),
  ),
);
const lowerTeeth = join(
  0.002,
  ...SIDES.flatMap(([, s]) =>
    [0.16, 0.22, 0.28, 0.34, 0.415].map((u, i) => {
      const w = (0.068 - u * 0.093) * s;
      const long = i === 4 ? 0.07 : 0.034 + 0.01 * (i % 2);
      return jaw.limb([u, 0.008, w], [u - 0.004, 0.016 + long, w * 0.96], 0.0115, 0.002);
    }),
  ),
);

const talons = SIDES.flatMap(([side, s]): Part[] => {
  const { paw, foot } = joints(s);
  return (
    [
      ['paw', paw],
      ['foot', foot],
    ] as const
  ).map(([bone, from]) =>
    bony(
      join(
        0.002,
        ...[-0.075, 0, 0.075].map((apart, i) => {
          const at: Vec = [
            from[0] + 0.1 - Math.abs(i - 1) * 0.02,
            from[1] - 0.035,
            from[2] + apart,
          ];
          const middle: Vec = [at[0] + 0.05, at[1] - 0.01, at[2] + apart * 0.12];
          return join(
            0.008,
            limb(at, middle, 0.021, 0.017),
            limb(middle, [middle[0] + 0.03, middle[1] - 0.06, middle[2]], 0.017, 0.003),
          );
        }),
        limb(
          [from[0] - 0.045, from[1] - 0.01, from[2]],
          [from[0] - 0.075, from[1] - 0.075, from[2]],
          0.017,
          0.003,
        ),
      ),
      `${bone}${side}`,
      [
        [from[0] - 0.14, from[1] - 0.17, from[2] - 0.16],
        [from[0] + 0.24, from[1] + 0.04, from[2] + 0.16],
      ],
    ),
  );
});

/** The fingers of the wing, thin and with their knuckles. */
const fingers = SIDES.flatMap(([side, s]): Part[] => {
  const { wrist, thumb, fingers: all } = wing(s);
  const parts = all.map(([first, second, tip], i): Part => {
    const some: Piece[] = [
      { bone: `finger${i}a${side}`, soft: 0.02, solid: limb(wrist, first, 0.036, 0.025) },
      { bone: `finger${i}b${side}`, soft: 0.02, solid: limb(first, second, 0.026, 0.018) },
      { bone: `finger${i}c${side}`, soft: 0.015, solid: limb(second, tip, 0.018, 0.004) },
    ];
    const ends = [wrist, first, second, tip];
    const corner = (pick: (...values: number[]) => number, more: number) =>
      [0, 1, 2].map((axis) => pick(...ends.map((each) => each[axis])) + more) as unknown as Vec;
    return {
      solid: clay(some),
      pull: pullOf(some, () => 0.03),
      surface: hideOf(DARK),
      cell: 0.014,
      detail: 0.2,
      box: [corner(Math.min, -0.06), corner(Math.max, 0.06)],
    };
  });
  return [
    ...parts,
    bony(
      join(
        0.01,
        limb(wrist, thumb, 0.03, 0.02),
        limb(thumb, [thumb[0] + 0.1, thumb[1] - 0.07, thumb[2]], 0.02, 0.003),
      ),
      `hand${side}`,
      [
        [wrist[0] - 0.05, wrist[1] - 0.15, wrist[2] - 0.14],
        [thumb[0] + 0.15, thumb[1] + 0.08, wrist[2] + 0.14],
      ],
      0.01,
      0.3,
    ),
  ];
});

function hideOf(color: Vec): Part['surface'] {
  return () => ({ color, gloss: 0.4 });
}

const ARROW = SPINE[0];
const arrow: Solid = (x, y, z) => {
  const u = ARROW[1] + 0.03 - x;
  const v = Math.abs(y - ARROW[2]);
  // Wide at the back, with two barbs, and sharp at the end.
  const wide = u < 0.1 ? 0.15 * ((u + 0.08) / 0.18) : 0.15 * (1 - (u - 0.1) / 0.36);
  const outline = Math.max((v - Math.max(0, wide)) * 0.75, -0.075 - u + v * 0.55, u - 0.47);
  return Math.max(outline, Math.abs(z) - 0.02 + v * 0.09);
};

const SKIN: Vec = [0.5, 0.085, 0.035];

/** The skin of the wings: sheets as thin as paper between the fingers, that bend with them. */
const membranes: Sheet[] = SIDES.flatMap(([side, s]): Sheet[] => {
  const { root, elbow: bend, wrist, fingers: all, flank } = wing(s);
  const finger = (i: number): Edge => {
    const [first, second, tip] = all[i];
    return [
      { at: wrist, bone: `finger${i}a${side}` },
      { at: first, bone: `finger${i}b${side}` },
      { at: second, bone: `finger${i}c${side}` },
      { at: tip, bone: `finger${i}c${side}` },
    ];
  };
  const front: Vec = [0.62, 0.2, 0.22 * s];
  const arm: Edge = [
    { at: wrist, bone: `ulna${side}` },
    { at: bend, bone: `ulna${side}` },
    { at: flank, bone: 'hips' },
  ];
  return [
    ...[0, 1, 2].map((i): Sheet => ({
      edges: [finger(i), finger(i + 1)],
      across: 9,
      along: 14,
      notch: 0.2,
      color: SKIN,
    })),
    { edges: [finger(3), arm], across: 10, along: 14, notch: 0.16, color: SKIN },
    {
      edges: [
        [
          { at: bend, bone: `ulna${side}` },
          { at: flank, bone: 'hips' },
        ],
        [
          { at: root, bone: `wing${side}` },
          { at: [-0.3, 0.2, 0.2 * s], bone: 'waist' },
          { at: flank, bone: 'hips' },
        ],
      ],
      across: 6,
      along: 9,
      notch: 0,
      color: SKIN,
    },
    // The small one in front of the elbow.
    {
      edges: [
        [
          { at: wrist, bone: `hand${side}` },
          { at: front, bone: 'chest' },
        ],
        [
          { at: wrist, bone: `ulna${side}` },
          { at: bend, bone: `wing${side}` },
          { at: root, bone: `wing${side}` },
        ],
      ],
      across: 6,
      along: 10,
      notch: 0,
      color: SKIN,
    },
  ];
});

export const dragon: Figure = {
  bones,
  sheets: membranes,
  box: [
    [-3.8, -1.2, -1.9],
    [2.95, 1.62, 1.9],
  ],
  parts: [
    { solid: skin, pull, surface: hide, cell: 0.018, detail: 0.24 },
    {
      solid: crest,
      pull,
      worn: rough,
      surface: () => ({ ...RED, gloss: 0.35 }),
      cell: 0.0125,
      detail: 0.2,
      box: [
        [-3.7, -0.1, -0.08],
        [2.4, 1.6, 0.08],
      ],
    },
    {
      solid: arrow,
      pull: rigid('tail8'),
      surface: () => ({ ...RED, gloss: 0.35 }),
      cell: 0.0115,
      detail: 0.3,
      box: [
        [-4.15, -0.3, -0.05],
        [-3.45, 0.18, 0.05],
      ],
    },
    bony(horns, 'head', HEAD_BOX, 0.0085, 0.2),
    bony(upperTeeth, 'head', HEAD_BOX, 0.0065, 0.35),
    bony(lowerTeeth, 'jaw', HEAD_BOX, 0.0065, 0.35),
    ...talons,
    ...fingers,
    {
      solid: join(
        0.02,
        flat(jaw.limb([0.12, 0.022, 0], [0.33, 0.045, 0], 0.02, 0.016), 1.8),
        ...SIDES.map(([, s]) => jaw.limb([0.33, 0.045, 0], [0.45, 0.075, 0.022 * s], 0.012, 0.003)),
      ),
      pull: rigid('tongue'),
      surface: () => ({ color: [0.72, 0.1, 0.12], gloss: 0.8 }),
      cell: 0.008,
      detail: 0.35,
      box: HEAD_BOX,
    },
    ...SIDES.flatMap(([, s]): Part[] => {
      const at = eyeAt(s);
      const box: Part['box'] = [
        at.map((each) => each - 0.05) as unknown as Vec,
        at.map((each) => each + 0.05) as unknown as Vec,
      ];
      return [
        {
          solid: ball(at, 0.027),
          pull: rigid('head'),
          surface: () => ({ color: [1, 0.66, 0.08], gloss: 1 }),
          cell: 0.008,
          detail: 0.5,
          box,
        },
        {
          solid: meet(
            0.002,
            over(ball(at, 0.027), 0.0025),
            head.egg(0.19, 0.048, 0.1 * s, [0.0065, 0.024, 0.05]),
          ),
          pull: rigid('head'),
          surface: () => BLACK,
          cell: 0.004,
          detail: 0.4,
          box,
        },
      ];
    }),
  ],
};
