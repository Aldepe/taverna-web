import { Euler, Quaternion, Vector3 } from 'three';
import { fraction, type Key, loop, smooth } from './curves';
import type { Flight } from './dragon';
import type { Stance } from './knight';

/** The duel starts again after these seconds. */
export const DUEL = 20;

/** When the lance reaches the dragon. */
export const STRIKE = 13.1;
const BREATH = [8.0, 10.6] as const;

export interface Moment {
  flight: Flight;
  stance: Stance;
  /** How strong the dragon breathes fire, from 0 to 1. */
  breath: number;
  /** Where the camera is, what it looks at and how much it sees, in degrees from top to bottom. */
  eye: Vector3;
  target: Vector3;
  angle: number;
  /** How much the camera shakes. */
  shake: number;
  /** How fast the time goes by. At the strike it almost stops. */
  pace: number;
}

const line = (...keys: Key[]) => loop(DUEL, keys);
const path = (keys: [when: number, x: number, y: number, z: number][]) => {
  const axes = [1, 2, 3].map((axis) => line(...keys.map((key): Key => [key[0], key[axis]])));
  return (when: number) => new Vector3(...axes.map((axis) => axis(when)));
};

/**
 * First it comes from behind, against the sun, and flies over the knight. Then it turns round and breathes fire, it
 * comes down to finish him, the lance gets there before, and it goes away over the hills.
 */
const WAY = path([
  [0, -13, 8.5, -26],
  [2, -8, 6.6, -15],
  [3.6, -3.4, 5.4, -7],
  [5.0, 1.6, 4.9, -3.4],
  [6.4, 4.4, 4.5, -2.2],
  [7.6, 4.1, 3.75, -1.3],
  [9.2, 3.95, 3.45, -1.0],
  [10.8, 4.1, 3.9, -1.1],
  [12.0, 4.7, 4.3, -1.0],
  [12.7, 4.1, 3.2, -0.5],
  [STRIKE, 3.85, 2.75, -0.35],
  [13.9, 4.6, 3.5, -0.9],
  [15.2, 5.4, 5.2, -4],
  [16.8, 7.5, 7.6, -13],
  [18.4, 5, 11, -34],
]);
/** Where its nose points: to both sides, up and down, and how much it leans over one wing, in degrees. */
const TURN = [
  line(
    [0, -52],
    [2, -48],
    [3.6, -36],
    [5.0, -20],
    [5.9, 40],
    [6.8, 130],
    [7.6, 166],
    [9.2, 170],
    [12.0, 172],
    [STRIKE, 174],
    [13.9, 176],
    [15.2, 128],
    [16.8, 74],
    [18.4, 100],
  ),
  line(
    [0, -14],
    [2, -10],
    [3.6, -4],
    [5.0, 4],
    [6.4, 26],
    [7.6, 56],
    [9.2, 50],
    [10.8, 54],
    [12.0, 44],
    [12.7, 2],
    [STRIKE, 10],
    [13.9, 48],
    [15.2, 34],
    [16.8, 16],
    [18.4, 6],
  ),
  line(
    [0, 8],
    [2, -10],
    [3.6, -14],
    [5.0, -8],
    [6.0, 30],
    [6.8, 26],
    [7.6, 4],
    [9.2, 0],
    [12.0, 0],
    [STRIKE, -6],
    [13.9, 10],
    [15.2, 30],
    [16.8, 18],
    [18.4, -4],
  ),
].map((each) => (when: number) => (each(when) * Math.PI) / 180);

const EFFORT = line(
  [0, 0.55],
  [2.4, 0.35],
  [3.6, 0.8],
  [5.0, 0.9],
  [6.4, 1],
  [9.2, 0.85],
  [12.0, 1],
  [12.6, 0.4],
  [STRIKE, 0.3],
  [13.7, 1],
  [15.2, 1],
  [18.4, 0.7],
);
/** Beats since the start. There is a whole number of them in each duel. */
const BEATS = [
  [0, 0],
  [2, 1.5],
  [3.6, 3],
  [6.4, 6.6],
  [9.2, 10.4],
  [12.2, 14.4],
  [STRIKE, 15.15],
  [15.2, 18.4],
  [18.4, 21.6],
  [DUEL, 23],
] as const;
const SPREAD = line([0, 1], [5, 1], [12.0, 1], [12.6, 0.62], [STRIKE, 0.85], [13.7, 1], [18.4, 1]);
const ARCH = line(
  [0, 0.05],
  [3.6, 0.1],
  [5.4, 0.25],
  [6.8, 0.75],
  [7.7, 1.1],
  [8.2, 0.5],
  [10.4, 0.42],
  [11.4, 0.85],
  [12.4, 0.6],
  [STRIKE, 0.35],
  [13.6, 1.05],
  [15.0, 0.3],
  [18.4, 0.05],
);
const JAW = line(
  [0, 0.1],
  [2.4, 0.2],
  [3.4, 0.9],
  [4.6, 0.75],
  [5.6, 0.15],
  [7.2, 0.2],
  [7.9, 1],
  [10.5, 1],
  [11.0, 0.25],
  [12.2, 0.7],
  [STRIKE, 0.95],
  [13.5, 1],
  [14.6, 0.8],
  [15.6, 0.2],
);
const CLAWS = line(
  [0, 0],
  [5.0, 0.05],
  [6.6, 0.7],
  [9.2, 0.75],
  [11.4, 0.7],
  [12.6, 1],
  [13.9, 0.9],
  [15.4, 0.2],
  [18.4, 0],
);
const RISE = line([0, 0], [6.4, 0], [7.0, 0.1], [7.9, 1], [10.6, 1], [11.0, 0.6], [11.6, 0]);
const EMBER = line([0, 0], [6.3, 0], [7.2, 0.9], [8.0, 1], [10.5, 1], [11.2, 0.25], [12.0, 0]);

const LEAN = line(
  [0, 0.2],
  [3.4, 0.24],
  [4.6, 0.34],
  [6.4, 0.16],
  [7.8, 0.3],
  [10.4, 0.34],
  [11.4, 0.2],
  [12.4, 0.46],
  [STRIKE, 0.5],
  [13.6, 0.24],
  [15.4, 0.08],
  [18.4, 0.16],
);
const CHARGE = line(
  [0, 0],
  [6.4, 0.02],
  [8, 0.12],
  [10.6, 0.12],
  [11.4, 0.5],
  [12.2, 1],
  [13.5, 1],
  [14.6, 0.3],
  [15.6, 0],
  [18.4, 0],
);
const GUARD = line(
  [0, 0],
  [6.6, 0],
  [7.5, 0.92],
  [8.0, 1],
  [10.6, 1],
  [11.4, 0.55],
  [12.4, 0.3],
  [13.6, 0.35],
  [15.0, 0],
  [18.4, 0],
);

const EYE = path([
  [0, 3.4, 1.4, 8.8],
  [2.4, 3.5, 1.35, 8.6],
  [4.6, 2.8, 1.55, 10.2],
  [6.6, 0.4, 1.9, 12.2],
  [8.4, -0.3, 1.8, 11.6],
  [10.4, 0.2, 1.65, 11.0],
  [11.8, 1.8, 1.5, 11.8],
  [STRIKE, 3.0, 1.5, 10.4],
  [14.2, 2.4, 1.6, 11.8],
  [16.4, 1.6, 1.7, 10.8],
  [18.4, 2.5, 1.45, 9.4],
]);
const TARGET = path([
  [0, 0.25, 2.5, 0],
  [2.4, 0.1, 2.75, 0],
  [4.6, 0.7, 2.8, 0],
  [6.6, 1.5, 2.75, 0],
  [8.4, 1.4, 2.5, 0],
  [10.4, 1.4, 2.45, 0],
  [11.8, 1.5, 2.5, 0],
  [STRIKE, 1.35, 2.2, 0],
  [14.2, 1.6, 2.75, 0],
  [16.4, 1.3, 3.0, 0],
  [18.4, 0.5, 2.6, 0],
]);
const ANGLE = line(
  [0, 37],
  [2.4, 40],
  [4.6, 40],
  [6.6, 38],
  [8.4, 37],
  [10.4, 38],
  [11.8, 38],
  [STRIKE, 38],
  [14.2, 38],
  [16.4, 37],
  [18.4, 36],
);

const pulse = (when: number, start: number, up: number, down: number) =>
  smooth(start, start + up, when) * (1 - smooth(start + up, start + up + down, when));

const turnAt = (when: number) => {
  const [side, up, roll] = TURN.map((each) => each(when));
  return new Quaternion().setFromEuler(new Euler(roll, side, up, 'YZX'));
};

function beatsAt(when: number): number {
  const i = Math.max(
    1,
    BEATS.findIndex(([time]) => time >= when),
  );
  const [[t0, b0], [t1, b1]] = [BEATS[i - 1], BEATS[i]];
  return b0 + ((b1 - b0) * (when - t0)) / (t1 - t0);
}

/** How everything is after some seconds. */
export function momentAt(time: number): Moment {
  const when = fraction(time / DUEL) * DUEL;
  const at = WAY(when);
  const breath =
    smooth(BREATH[0], BREATH[0] + 0.25, when) * (1 - smooth(BREATH[1] - 0.3, BREATH[1], when));
  const helmet = new Vector3(0.3, 2.25, 0);
  // It keeps looking at the knight, but it looks in front when it arrives and when it goes away.
  const ahead = at.clone().add(new Vector3(9, 0, 0).applyQuaternion(turnAt(when)));
  const watching = smooth(2.2, 3.4, when) * (1 - smooth(14.6, 16, when));
  const foe = at.clone().add(new Vector3(0, 0.2, 0));
  const strike = pulse(when, STRIKE - 0.02, 0.06, 0.9);
  return {
    flight: {
      at,
      turn: turnAt(when),
      before: (seconds) => turnAt(when - seconds),
      beat: beatsAt(when),
      effort: EFFORT(when),
      spread: SPREAD(when),
      look: ahead.lerp(helmet, watching),
      arch: ARCH(when),
      jaw: JAW(when) + breath * 0.05 * Math.sin(when * 40),
      claws: CLAWS(when),
      fire: RISE(when),
      glow: EMBER(when),
    },
    stance: {
      lean: LEAN(when),
      foe,
      charge: CHARGE(when),
      guard: GUARD(when),
      push: breath * (0.75 + 0.25 * Math.sin(when * 23)) + strike * 0.4,
    },
    breath,
    eye: EYE(when),
    target: TARGET(when),
    angle: ANGLE(when),
    shake: breath * 0.35 + strike + 0.3 * pulse(when, 3.5, 0.6, 1.2),
    pace:
      1 -
      0.78 *
        smooth(STRIKE - 0.12, STRIKE - 0.02, when) *
        (1 - smooth(STRIKE + 0.12, STRIKE + 0.34, when)),
  };
}
