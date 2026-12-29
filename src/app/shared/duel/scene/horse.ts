import { clamp, fraction, smooth, Track } from './curves';
import { Joint, Puppet } from './puppet';

/** How long a stride lasts, in seconds, and how fast the ground goes by, in metres per second. */
export const STRIDE = 0.58;
export const SPEED = 8;

/** The part of the stride that each hoof spends on the ground, and how far the horse goes meanwhile. */
const STANCE = 0.24;
const REACH = SPEED * STRIDE * STANCE;
/** How fast the ground goes by while a hoof is in the air, to land without sliding. */
const LANDING = -SPEED * STRIDE * (1 - STANCE);

interface Pace {
  x: Track;
  y: Track;
  /** The direction of the pastern, in degrees. */
  pastern: Track;
}

/** The way of a hoof through the air, from the ground behind to the ground in front. Zero is under the joint above. */
const FORE_START = 0.66;
const FORE_AIR: Pace = {
  x: new Track(
    [
      [0, FORE_START - REACH],
      [0.16, -0.6],
      [0.4, -0.2],
      [0.66, 0.42],
      [0.86, 0.82],
      [1, FORE_START],
    ],
    LANDING,
    LANDING,
  ),
  y: new Track(
    [
      [0, 0.1],
      [0.16, 0.36],
      [0.4, 0.6],
      [0.66, 0.62],
      [0.86, 0.3],
      [1, 0.09],
    ],
    2.2,
    -1.3,
  ),
  pastern: new Track(
    [
      [0, -118],
      [0.16, -176],
      [0.4, -178],
      [0.66, -118],
      [0.86, -58],
      [1, -50],
    ],
    -300,
    0,
  ),
};
const HIND_START = 0.56;
const HIND_AIR: Pace = {
  x: new Track(
    [
      [0, HIND_START - REACH],
      [0.16, -0.72],
      [0.4, -0.28],
      [0.66, 0.24],
      [0.86, 0.66],
      [1, HIND_START],
    ],
    LANDING,
    LANDING,
  ),
  y: new Track(
    [
      [0, 0.1],
      [0.16, 0.34],
      [0.4, 0.5],
      [0.66, 0.4],
      [0.86, 0.2],
      [1, 0.09],
    ],
    2.0,
    -0.8,
  ),
  pastern: new Track(
    [
      [0, -120],
      [0.16, -165],
      [0.4, -160],
      [0.66, -112],
      [0.86, -62],
      [1, -50],
    ],
    -260,
    0,
  ),
};
/** While it carries the weight, the pastern sinks, and at the end the hoof rolls over its toe. */
const GROUND_PASTERN = new Track(
  [
    [0, -50],
    [0.45, -34],
    [0.75, -62],
    [1, -118],
  ],
  -40,
  -190,
);
const GROUND_LIFT = new Track(
  [
    [0, 0.09],
    [0.7, 0.09],
    [1, 0.1],
  ],
  0,
  0.2,
);
/** How much a foreleg folds: the distance from the elbow to the fetlock, 1 when it is straight. */
const FOLD = new Track(
  [
    [0, 0.99],
    [0.16, 0.8],
    [0.42, 0.52],
    [0.68, 0.72],
    [0.88, 0.985],
    [1, 0.99],
  ],
  -0.6,
  0,
);

/** When each hoof lands: the hind ones first, then the fore ones, and then all four are in the air. */
const LANDS = { hindL: 0, hindR: 0.13, foreL: 0.32, foreR: 0.48 };

const RADIANS = Math.PI / 180;
const wave = (phase: number, peak: number) => Math.cos((phase - peak) * Math.PI * 2);

interface Point {
  x: number;
  y: number;
}

/** The horse and how it gallops. */
export class Horse {
  private readonly trunk: Joint[];
  private readonly neck: Joint[];
  private readonly fore: Leg[];
  private readonly hind: Leg[];

  constructor(readonly puppet: Puppet) {
    const joints = (...names: string[]) => names.map((name) => puppet.joint(name));
    this.trunk = joints('pelvis', 'loin', 'back', 'chest');
    this.neck = joints('neck1', 'neck2', 'neck3', 'head', 'jaw', 'earR', 'earL');
    const leg = (names: string[], side: 'R' | 'L') =>
      new Leg(joints(...names.map((name) => name + side)));
    this.fore = (['L', 'R'] as const).map((side) =>
      leg(['scapula', 'humerus', 'radius', 'cannon', 'pastern', 'hoof'], side),
    );
    this.hind = (['L', 'R'] as const).map((side) =>
      leg(['femur', 'tibia', 'hock', 'pasternH', 'hoofH'], side),
    );
  }

  /** The hooves that touch the ground between two moments of the stride. */
  landed(before: number, now: number): Joint[] {
    return Object.entries(LANDS).flatMap(([name, when]) => {
      const passed = fraction(now - when) < fraction(before - when) && fraction(now - before) < 0.5;
      return passed
        ? [(name.startsWith('hind') ? this.hind : this.fore)[name.endsWith('L') ? 0 : 1].end]
        : [];
    });
  }

  /** Puts it as it is at one moment of the stride, between 0 and 1. */
  gallop(phase: number): void {
    const [pelvis, loin, back, chest] = this.trunk;
    const flex = 13 * RADIANS * wave(phase, 0.92);
    const pitch = 5 * RADIANS * wave(phase, 0.12);
    const lift = 0.045 * wave(phase, 0.87) - 0.02;
    // It turns around its middle, so the withers and the croup go up and down in turns.
    const middle = 0.5;
    pelvis.place(
      pelvis.rest.x + 0.03 * wave(phase, 0.9) + middle * (1 - Math.cos(pitch)),
      pelvis.rest.y + lift - middle * Math.sin(pitch) - 0.02 * wave(phase, 0.92),
      0,
      pitch + flex * 0.62,
    );
    loin.bend(-flex * 0.5);
    back.bend(-flex * 0.36);
    chest.bend(-flex * 0.24);

    const nod = 8 * RADIANS * wave(phase, 0.14);
    const [neck1, neck2, neck3, head, jaw, earR, earL] = this.neck;
    neck1.bend(-9 * RADIANS + nod * 0.6 - pitch * 0.5);
    neck2.bend(-3 * RADIANS + nod * 0.3);
    neck3.bend(nod * 0.1);
    head.bend(9 * RADIANS - nod * 0.7 - pitch * 0.4);
    jaw.bend(-3 * RADIANS);
    earR.bend(14 * RADIANS);
    earL.bend(18 * RADIANS);

    this.hind[0].reachBack(fraction(phase - LANDS.hindL));
    this.hind[1].reachBack(fraction(phase - LANDS.hindR));
    this.fore[0].reachForward(fraction(phase - LANDS.foreL));
    this.fore[1].reachForward(fraction(phase - LANDS.foreR));
  }
}

class Leg {
  private readonly lengths: number[];
  private readonly angles: number[];

  /** The joints from the body to the hoof. */
  constructor(private readonly joints: Joint[]) {
    const spans = joints.slice(1).map(({ rest }, i) => rest.clone().sub(joints[i].rest));
    this.lengths = spans.map(({ x, y }) => Math.hypot(x, y));
    this.angles = spans.map(({ x, y }) => Math.atan2(y, x));
  }

  /** The hoof. */
  get end(): Joint {
    return this.joints[this.joints.length - 1];
  }

  /** A foreleg: the shoulder blade swings, and the rest goes where the hoof needs it. */
  reachForward(phase: number): void {
    const [scapula, humerus, radius, cannon, pastern] = this.joints;
    const [, upper, fore, shin, foot] = this.lengths;
    const fetlock = this.fetlock(phase, FORE_AIR, FORE_START, radius.rest.x, foot);
    const swing = clamp((fetlock.x - pastern.rest.x) * 0.26, -0.2, 0.22);
    scapula.bend(swing - angleOf(scapula.parent!) * 0.5);
    humerus.follow();
    const whole = fore + shin;
    const air = (phase - STANCE) / (1 - STANCE);
    const fold = (air > 0 ? FOLD.at(air) : 0.99) * whole;
    const elbow = meeting(humerus.at, upper, fetlock, fold, -1);
    const knee = meeting(elbow, fore, fetlock, shin, 1);
    this.aim(1, humerus.at, elbow);
    this.aim(2, elbow, knee);
    this.aim(3, knee, fetlock);
    cannon.at.z = pastern.at.z;
  }

  /** A hind leg: the stifle and the hock can only open and close together. */
  reachBack(phase: number): void {
    const [femur, tibia, , pastern] = this.joints;
    const [thigh, gaskin, shin, foot] = this.lengths;
    const fetlock = this.fetlock(phase, HIND_AIR, HIND_START, femur.rest.x, foot);
    femur.follow();
    const wanted = Math.hypot(fetlock.x - femur.at.x, fetlock.y - femur.at.y);
    const [first, second, third] = this.angles;
    const open = (turn: number) => {
      const knee = first - turn * (first - second);
      const heel = knee + turn * (third - second);
      return {
        x: thigh * Math.cos(first) + gaskin * Math.cos(knee) + shin * Math.cos(heel),
        y: thigh * Math.sin(first) + gaskin * Math.sin(knee) + shin * Math.sin(heel),
      };
    };
    let [straight, folded] = [0.12, 1.75];
    for (let round = 0; round < 24; round++) {
      const turn = (straight + folded) / 2;
      const { x, y } = open(turn);
      if (Math.hypot(x, y) > wanted) {
        straight = turn;
      } else {
        folded = turn;
      }
    }
    const end = open(straight);
    const turned =
      Math.atan2(fetlock.y - femur.at.y, fetlock.x - femur.at.x) - Math.atan2(end.y, end.x);
    const knee = first - straight * (first - second);
    const stifle = step(femur.at, thigh, first + turned);
    const hock = step(stifle, gaskin, knee + turned);
    this.aim(0, femur.at, stifle);
    this.aim(1, stifle, hock);
    this.aim(2, hock, fetlock);
    tibia.at.z = tibia.rest.z;
    pastern.at.z = pastern.rest.z;
  }

  /** Where the fetlock has to be for the hoof to follow its way. It also leaves the pastern and the hoof in place. */
  private fetlock(phase: number, air: Pace, start: number, under: number, foot: number): Point {
    const last = this.joints.length - 1;
    const flying = (phase - STANCE) / (1 - STANCE);
    const down = phase / STANCE;
    const [x, y, degrees] =
      flying > 0
        ? [air.x.at(flying), air.y.at(flying), air.pastern.at(flying)]
        : [start - REACH * down, GROUND_LIFT.at(down), GROUND_PASTERN.at(down)];
    const angle = degrees * RADIANS;
    const hoof = { x: under + x, y };
    const fetlock = step(hoof, foot, angle + Math.PI);
    this.aim(last - 1, fetlock, hoof);
    // Flat on the ground, and in the air it follows the pastern.
    const rested = this.angles[last - 1];
    const free = flying > 0 ? 1 - smooth(0.8, 1, flying) : smooth(0.55, 1, down);
    this.joints[last].place(hoof.x, hoof.y, this.joints[last].rest.z, (angle - rested) * free);
    return fetlock;
  }

  /** Puts a joint in a place, so that its bone gets to another one. */
  private aim(index: number, from: Point, to: Point): void {
    const joint = this.joints[index];
    const angle = Math.atan2(to.y - from.y, to.x - from.x) - this.angles[index];
    joint.place(from.x, from.y, joint.rest.z, angle);
  }
}

function step({ x, y }: Point, length: number, angle: number): Point {
  return { x: x + Math.cos(angle) * length, y: y + Math.sin(angle) * length };
}

/** The place at one distance from a point and at another one from a second point. There are two, one on each side. */
function meeting(a: Point, fromA: number, b: Point, fromB: number, side: 1 | -1): Point {
  const apart = clamp(
    Math.hypot(b.x - a.x, b.y - a.y),
    Math.abs(fromA - fromB) + 0.001,
    fromA + fromB - 0.001,
  );
  const straight = Math.atan2(b.y - a.y, b.x - a.x);
  const opening = Math.acos(
    clamp((fromA ** 2 + apart ** 2 - fromB ** 2) / (2 * fromA * apart), -1, 1),
  );
  return step(a, fromA, straight + opening * side);
}

export function angleOf({ turn }: Joint): number {
  return 2 * Math.atan2(turn.z, turn.w);
}
