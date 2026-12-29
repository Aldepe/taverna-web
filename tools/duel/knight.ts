import {
  type Bone,
  clay,
  type Figure,
  type Part,
  type Piece,
  pullOf,
  rigid,
  type Surface,
} from './figure.ts';
import { BLACK, BLUE, GOLD, MAIL, RED, STEEL, WOOD } from './paint.ts';
import {
  ball,
  cut,
  egg,
  flat,
  half,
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

/** Sitting on the horse, in the same place where the horse is when it stands still. */
const HIPS: Vec = [0.02, 1.66, 0];
const WAIST: Vec = [0.035, 1.8, 0];
const CHEST: Vec = [0.06, 1.98, 0];
const NECK: Vec = [0.09, 2.19, 0];
const HEAD: Vec = [0.105, 2.26, 0];
const shoulder = (s: number): Vec => [0.065, 2.12, 0.205 * s];
const elbow = (s: number): Vec => [0.045, 1.865, 0.33 * s];
const wrist = (s: number): Vec => [0.27, 1.77, 0.35 * s];
const hand = (s: number): Vec => [0.335, 1.745, 0.35 * s];
const hip = (s: number): Vec => [0.04, 1.63, 0.1 * s];
const knee = (s: number): Vec => [0.34, 1.3, 0.335 * s];
const ankle = (s: number): Vec => [0.35, 0.89, 0.36 * s];
const toe = (s: number): Vec => [0.53, 0.85, 0.385 * s];

const bones: Bone[] = [
  { name: 'hips', at: HIPS },
  { name: 'waist', parent: 'hips', at: WAIST },
  { name: 'chest', parent: 'waist', at: CHEST },
  { name: 'neck', parent: 'chest', at: NECK },
  { name: 'head', parent: 'neck', at: HEAD },
  ...SIDES.flatMap(([side, s]): Bone[] => [
    { name: `arm${side}`, parent: 'chest', at: shoulder(s) },
    { name: `forearm${side}`, parent: `arm${side}`, at: elbow(s) },
    { name: `hand${side}`, parent: `forearm${side}`, at: wrist(s) },
    { name: `thigh${side}`, parent: 'hips', at: hip(s) },
    { name: `shin${side}`, parent: `thigh${side}`, at: knee(s) },
    { name: `foot${side}`, parent: `shin${side}`, at: ankle(s) },
  ]),
  { name: 'shield', parent: 'forearmL', at: [0.2, 1.8, -0.4] },
  { name: 'lance', parent: 'handR', at: hand(1) },
];

const between = (a: Vec, b: Vec, t: number): Vec =>
  [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as unknown as Vec;
const painted = (surface: Surface) => () => surface;

const body: Piece[] = [
  { bone: 'hips', soft: 0.05, solid: egg([0.02, 1.68, 0], [0.135, 0.13, 0.17]) },
  { bone: 'waist', soft: 0.07, solid: egg([0.04, 1.84, 0], [0.115, 0.13, 0.15]) },
  { bone: 'chest', soft: 0.08, solid: egg([0.065, 2.0, 0], [0.145, 0.17, 0.19]) },
  { bone: 'chest', soft: 0.07, solid: limb([0.065, 2.1, -0.14], [0.065, 2.1, 0.14], 0.085, 0.085) },
];
const legs = SIDES.flatMap(([side, s]): Piece[] => [
  { bone: `thigh${side}`, soft: 0.06, solid: limb(hip(s), knee(s), 0.1, 0.072) },
  {
    bone: `shin${side}`,
    soft: 0.03,
    solid: limb(knee(s), between(knee(s), ankle(s), 0.35), 0.066, 0.068),
  },
  {
    bone: `shin${side}`,
    soft: 0.03,
    solid: limb(between(knee(s), ankle(s), 0.35), ankle(s), 0.068, 0.044),
  },
]);
const arms = SIDES.flatMap(([side, s]): Piece[] => [
  { bone: `arm${side}`, soft: 0.04, solid: limb(shoulder(s), elbow(s), 0.068, 0.05) },
  { bone: `forearm${side}`, soft: 0.02, solid: limb(elbow(s), wrist(s), 0.054, 0.04) },
]);
const softness = (bone: string) => (/hips|waist|chest/.test(bone) ? 0.06 : 0.025);

// The long blue coat over the armour. It falls to both sides of the saddle.
const under = [...body, ...legs];
const coatPull = pullOf(under, softness);
const drape = join(
  0.12,
  over(clay(body), 0.022),
  ...SIDES.map(([, s]) => over(limb(hip(s), between(hip(s), knee(s), 0.72), 0.115, 0.1), 0.02)),
  flat(limb([-0.02, 1.66, 0], [-0.12, 1.5, 0], 0.13, 0.15), 1.75),
);
const hem: Solid = (x, y, z) =>
  1.41 - 0.012 * Math.sin(Math.atan2(z, x - 0.1) * 11) - y + Math.max(0, x - 0.26) * 0.4;
const neckHole = ball([0.09, 2.24, 0], 0.105);
const sleeves = SIDES.map(([, s]) => ball([0.06, 2.1, 0.285 * s], 0.105));
const coat = cut(0.01, meet(0.012, drape, hem), neckHole, ...sleeves);

const pot = meet(
  0.03,
  join(
    0.03,
    flat(limb([0.105, 2.27, 0], [0.115, 2.42, 0], 0.142, 0.122), 0.86),
    limb([0.225, 2.2, 0], [0.232, 2.42, 0], 0.03, 0.02),
  ),
  half([0, 2.535, 0], [-0.1, 1, 0]),
  half([0.1, 2.2, 0], [0.32, -1, 0]),
);
const slit = egg([0.27, 2.395, 0], [0.12, 0.0125, 0.12]);
const helm = cut(
  0.004,
  pot,
  slit,
  ...[0, 1, 2].flatMap((i) =>
    SIDES.map(([, s]) => ball([0.215, 2.32 - i * 0.034, 0.066 * s], 0.0075)),
  ),
);

const plate = (
  solid: Solid,
  bone: string,
  surface: Surface,
  cell = 0.0105,
  detail = 0.3,
  box?: Part['box'],
): Part => ({
  solid,
  pull: rigid(bone),
  surface: painted(surface),
  cell,
  detail,
  box,
});
const around = (at: Vec, size: number): Part['box'] => [
  at.map((each) => each - size) as unknown as Vec,
  at.map((each) => each + size) as unknown as Vec,
];

/** The golden cross of the helmet: one band around the eyes and another one down the front. */
const cross: Solid = (x, y, z) =>
  Math.min(Math.abs(y - 2.395) - 0.029, Math.max(Math.abs(z) - 0.02, 0.13 - x));

const armour: Part[] = [
  {
    ...plate(helm, 'head', STEEL, 0.0095, 0.3, around([0.12, 2.36, 0], 0.22)),
    surface: (x, y, z) => ({ ...STEEL, trim: -cross(x, y, z) }),
  },
  plate(
    meet(0.004, over(pot, -0.012), half([0.1, 2.3, 0], [0, -1, 0])),
    'head',
    BLACK,
    0.012,
    0.15,
    around([0.12, 2.36, 0], 0.22),
  ),
  plate(
    join(0.01, ball([0.09, 2.545, 0], 0.03), limb([0.09, 2.53, 0], [0.06, 2.6, 0], 0.018, 0.024)),
    'head',
    GOLD,
    0.008,
    0.4,
    around([0.08, 2.56, 0], 0.09),
  ),
  // The mail around the neck.
  {
    solid: meet(
      0.01,
      join(
        0.05,
        limb([0.09, 2.25, 0], [0.075, 2.12, 0], 0.105, 0.13),
        flat(egg([0.07, 2.13, 0], [0.14, 0.06, 0.17]), 1),
      ),
      half([0, 2.27, 0], [0, 1, 0]),
    ),
    pull: (x, y) => [
      ['chest', 1 - Math.min(1, Math.max(0, (y - 2.14) / 0.08))],
      ['neck', Math.min(1, Math.max(0, (y - 2.14) / 0.08))],
    ],
    surface: painted(MAIL),
    cell: 0.015,
    detail: 0.3,
    box: around([0.08, 2.16, 0], 0.24),
  },
  {
    solid: coat,
    pull: coatPull,
    surface: (x, y, z) => ({
      ...BLUE,
      trim: Math.max(hem(x, y, z) + 0.026, 0.02 - neckHole(x, y, z)),
    }),
    cell: 0.0135,
    detail: 0.26,
  },
  // The belt.
  {
    solid: meet(
      0.004,
      over(coat, 0.008),
      (x, y) => Math.abs(y - 1.775 - (x - 0.04) * -0.12) - 0.019,
    ),
    pull: coatPull,
    worn: coat,
    surface: painted(GOLD),
    cell: 0.0115,
    detail: 0.35,
    box: around([0.04, 1.78, 0], 0.24),
  },
  {
    solid: clay(legs),
    pull: pullOf(legs, softness),
    surface: painted(STEEL),
    cell: 0.0145,
    detail: 0.17,
  },
  {
    solid: clay(arms),
    pull: pullOf(arms, softness),
    surface: painted(MAIL),
    cell: 0.0135,
    detail: 0.22,
  },
  ...SIDES.flatMap(([side, s]): Part[] => {
    const forearm = between(elbow(s), wrist(s), 0.5);
    return [
      // Shoulders, elbows and knees.
      {
        ...plate(
          meet(
            0.012,
            egg([0.065, 2.105, 0.225 * s], [0.115, 0.105, 0.1]),
            half([0.065, 2.105, 0.225 * s], [0, -1, -0.35 * s]),
          ),
          `arm${side}`,
          STEEL,
          0.0125,
          0.4,
          around([0.065, 2.12, 0.23 * s], 0.15),
        ),
        surface: (x, y, z) => ({
          ...STEEL,
          trim: 0.022 + half([0.065, 2.105, 0.225 * s], [0, -1, -0.35 * s])(x, y, z),
        }),
      },
      plate(
        join(
          0.012,
          ball(elbow(s), 0.066),
          flat(ball([0.02, 1.87, 0.385 * s], 0.05), 0.4, 0.385 * s),
        ),
        `forearm${side}`,
        STEEL,
        0.0125,
        0.3,
        around(elbow(s), 0.13),
      ),
      plate(
        limb(between(elbow(s), wrist(s), 0.22), between(elbow(s), wrist(s), 0.9), 0.058, 0.047),
        `forearm${side}`,
        STEEL,
        0.0125,
        0.25,
        around(forearm, 0.18),
      ),
      plate(
        join(
          0.012,
          ball(knee(s), 0.083),
          flat(ball([0.32, 1.29, 0.405 * s], 0.058), 0.35, 0.405 * s),
        ),
        `shin${side}`,
        GOLD,
        0.0135,
        0.3,
        around(knee(s), 0.14),
      ),
      // The glove: a cuff that opens and a closed hand.
      plate(
        join(
          0.012,
          limb(between(wrist(s), elbow(s), 0.32), wrist(s), 0.066, 0.042),
          turn(egg(hand(s), [0.055, 0.047, 0.042]), hand(s), [0, 0, -20]),
          limb([0.36, 1.725, 0.32 * s], [0.375, 1.77, 0.325 * s], 0.017, 0.015),
          ...[0, 1, 2].map((i) =>
            limb(
              [0.375 - i * 0.004, 1.752 - i * 0.022, 0.385 * s],
              [0.392 - i * 0.004, 1.75 - i * 0.022, 0.335 * s],
              0.0165,
              0.0145,
            ),
          ),
        ),
        `hand${side}`,
        STEEL,
        0.0095,
        0.32,
        around([0.3, 1.76, 0.35 * s], 0.16),
      ),
      plate(
        meet(
          0.012,
          join(
            0.03,
            limb(ankle(s), [0.42, 0.868, 0.37 * s], 0.048, 0.044),
            limb([0.42, 0.868, 0.37 * s], toe(s), 0.044, 0.022),
          ),
          half([0.4, 0.832, 0], [0.1, -1, 0]),
        ),
        `foot${side}`,
        STEEL,
        0.0115,
        0.28,
        around([0.43, 0.87, 0.37 * s], 0.17),
      ),
      // The stirrup and its strap.
      plate(
        join(
          0.004,
          limb([0.44, 0.825, 0.31 * s], [0.44, 0.825, 0.43 * s], 0.011, 0.011),
          limb([0.44, 0.825, 0.31 * s], [0.42, 0.97, 0.36 * s], 0.009, 0.009),
          limb([0.44, 0.825, 0.43 * s], [0.42, 0.97, 0.38 * s], 0.009, 0.009),
        ),
        `foot${side}`,
        GOLD,
        0.0085,
        0.3,
        around([0.43, 0.89, 0.37 * s], 0.12),
      ),
    ];
  }),
];

// A shield like an old flat iron, a little curved, with the letter of Taverna.
const SHIELD: Vec = [0.24, 1.8, -0.43];
const outline: Solid = (x, y) => {
  const u = Math.abs(x - SHIELD[0]);
  const v = y - SHIELD[1];
  const curve = 0.235 - 0.42 * Math.max(0, -v + 0.02) ** 1.55;
  return Math.max(v - 0.27, (u - curve) * 0.86);
};
const bulge = (x: number) => 0.6 * (x - SHIELD[0]) ** 2;
const sheet =
  (from: number, to: number): Solid =>
  (x, y, z) => {
    const depth = -(z - SHIELD[2]) - (0.03 - bulge(x));
    return Math.max(from - depth, depth - to);
  };
const letter: Solid = (x, y) => {
  const [u, v] = [x - SHIELD[0], y - SHIELD[1]];
  const bar = Math.max(
    Math.abs(u) - 0.135,
    Math.abs(v - 0.135) - 0.024 - 0.35 * Math.max(0, Math.abs(u) - 0.07),
  );
  const stem = Math.max(
    Math.abs(u) - 0.026 - 1.1 * Math.max(0, -v - 0.09) ** 1.4,
    Math.abs(v + 0.02) - 0.165,
  );
  return Math.min(bar, stem);
};
const shieldBox: Part['box'] = [
  [-0.06, 1.3, -0.53],
  [0.54, 2.12, -0.36],
];
const shield: Part[] = [
  {
    ...plate(meet(0.008, outline, sheet(-0.012, 0.008)), 'shield', BLUE, 0.0125, 0.4, shieldBox),
    surface: (x, y, z) => ({
      ...BLUE,
      gloss: 0.3,
      trim: Math.max(outline(x, y, z) + 0.03, -letter(x, y, z)),
    }),
  },
];

// The lance points forward from the hand. It is painted in stripes and has a steel point.
const HAND = hand(1);
const [BUTT, TIP] = [-0.95, 2.45];
const shaft: Solid = (x, y, z) =>
  Math.max(
    Math.hypot(y - HAND[1], z - HAND[2]) - 0.0235 + 0.004 * Math.max(0, x - HAND[0]),
    BUTT - (x - HAND[0]),
    x - HAND[0] - TIP,
  );
const lanceBox: Part['box'] = [
  [HAND[0] - 1, HAND[1] - 0.14, HAND[2] - 0.14],
  [HAND[0] + 2.8, HAND[1] + 0.14, HAND[2] + 0.14],
];
const lance: Part[] = [
  {
    solid: shaft,
    pull: rigid('lance'),
    surface: (x) =>
      x < HAND[0] + 0.24 ? WOOD : { ...RED, trim: Math.abs(((x - HAND[0]) % 0.34) - 0.17) - 0.115 },
    cell: 0.0125,
    detail: 0.45,
    box: lanceBox,
  },
  plate(
    limb(
      [HAND[0] + TIP - 0.03, HAND[1], HAND[2]],
      [HAND[0] + TIP + 0.27, HAND[1], HAND[2]],
      0.026,
      0.002,
    ),
    'lance',
    STEEL,
    0.008,
    0.5,
    around([HAND[0] + TIP + 0.1, HAND[1], HAND[2]], 0.22),
  ),
  // The round plate that covers the hand.
  plate(
    limb([HAND[0] + 0.08, HAND[1], HAND[2]], [HAND[0] + 0.23, HAND[1], HAND[2]], 0.1, 0.028),
    'lance',
    GOLD,
    0.0125,
    0.35,
    around([HAND[0] + 0.12, HAND[1], HAND[2]], 0.17),
  ),
];

export const knight: Figure = {
  bones,
  box: [
    [-0.4, 0.78, -0.56],
    [0.72, 2.66, 0.56],
  ],
  parts: [...armour, ...shield, ...lance],
};
