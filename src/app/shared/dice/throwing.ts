import {
  Body,
  Box,
  ConvexPolyhedron,
  GSSolver,
  Plane,
  Quaternion as Turn,
  Vec3,
  World,
} from 'cannon-es';
import { Quaternion, Vector3 } from 'three';
import { Die, sidesOf, sideTowards, solid, turnFrom } from './solids';

/** Where they roll: a table with walls, and the side from which they come in. */
export interface Room {
  width: number;
  depth: number;
  from: readonly [number, number];
  strength: number;
}

/** A whole throw, worked out before anybody sees it: where each die is in each step. */
export interface Throw {
  frames: Float32Array;
  steps: number;
  /** How long it is seen. */
  seconds: number;
  /** How each one has been left. */
  ends: Quaternion[];
}

const STEP = 1 / 120;
/** They go a bit faster than the real ones, because everybody is waiting for them. */
const HASTE = 1.35;
/** Of each die in each step: its place and its turn. */
export const NUMBERS = 7;
const LONGEST = 4.2;
const GRAVITY = -62;
/** They roll freely for a while, and then the cloth of the table begins to stop them. */
const FREE = 70;
const QUIET = 12;
const FLAT = 0.985;
const UP = new Vector3(0, 1, 0);

/** The same seed always gives the same throw. */
function chance(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** If one of them is left leaning on something, nobody could read it, so it is thrown again. */
export function simulate(dice: readonly Die[], room: Room, seed: number, tries = 6): Throw {
  const world = tableOf(room);
  const next = chance(seed);
  const bodies = dice.map((die, i) => {
    const body = bodyOf(die);
    toss(body, room, i, Math.min(dice.length, 3), next);
    world.addBody(body);
    return body;
  });
  const frames: number[] = [];
  let [steps, still] = [0, 0];
  for (; steps < LONGEST / STEP && still < QUIET; steps++) {
    world.step(STEP);
    for (const { position, quaternion } of bodies) {
      frames.push(...position.toArray(), ...quaternion.toArray());
    }
    if (steps === FREE) {
      bodies.forEach((body) => Object.assign(body, { angularDamping: 0.8, linearDamping: 0.7 }));
    }
    const isStill = bodies.every(
      ({ velocity, angularVelocity }) =>
        velocity.lengthSquared() < 0.03 && angularVelocity.lengthSquared() < 0.06,
    );
    still = isStill ? still + 1 : 0;
  }
  const ends = bodies.map(({ quaternion }) => new Quaternion(...quaternion.toArray()));
  const areFlat = dice.every(({ sides }, i) =>
    solid(sides).faces.some((face) => -face.normal.clone().applyQuaternion(ends[i]).y > FLAT),
  );
  return areFlat || !tries
    ? { frames: new Float32Array(frames), steps, seconds: (steps * STEP) / HASTE, ends }
    : simulate(dice, room, seed + 977, tries - 1);
}

function tableOf({ width, depth }: Room): World {
  const world = new World({ gravity: new Vec3(0, GRAVITY, 0) });
  (world.solver as GSSolver).iterations = 14;
  world.defaultContactMaterial.friction = 0.18;
  world.defaultContactMaterial.restitution = 0.42;
  const wall = (x: number, z: number, turn: Turn) => {
    const plane = new Body({ mass: 0, shape: new Plane(), quaternion: turn });
    plane.position.set(x, 0, z);
    world.addBody(plane);
  };
  const turned = (x: number, y: number) => new Turn().setFromEuler(x, y, 0);
  wall(0, 0, turned(-Math.PI / 2, 0));
  wall(-width / 2, 0, turned(0, Math.PI / 2));
  wall(width / 2, 0, turned(0, -Math.PI / 2));
  wall(0, -depth / 2, turned(0, 0));
  wall(0, depth / 2, turned(0, Math.PI));
  return world;
}

function bodyOf({ sides }: Die): Body {
  const { corners, hull } = solid(sides);
  const shape =
    sides === 6
      ? new Box(new Vec3(0.72, 0.72, 0.72))
      : new ConvexPolyhedron({
          vertices: corners.map(({ x, y, z }) => new Vec3(x, y, z)),
          faces: hull,
        });
  return new Body({ mass: 1, shape, angularDamping: 0.16, linearDamping: 0.12 });
}

/** Out of the hand, three in each row, towards the middle of the table. */
function toss(body: Body, { from, strength }: Room, i: number, inARow: number, next: () => number) {
  const aim = Math.atan2(-from[1], -from[0]);
  const [row, column] = [i % 3, Math.floor(i / 3)];
  const aside = (row - (inARow - 1) / 2) * 2.4;
  const behind = (1.2 + column * 2.4) * 0.4;
  body.position.set(
    from[0] + Math.cos(aim + Math.PI / 2) * aside + Math.cos(aim) * behind,
    3 + column * 1.5 + next(),
    from[1] + Math.sin(aim + Math.PI / 2) * aside + Math.sin(aim) * behind,
  );
  const speed = strength * (0.8 + next() * 0.45);
  const angle = aim + (next() - 0.5) * 0.35;
  body.velocity.set(Math.cos(angle) * speed, -4 * next(), Math.sin(angle) * speed);
  body.angularVelocity.set((next() - 0.5) * 46, (next() - 0.5) * 30, (next() - 0.5) * 46);
  body.quaternion.setFromEuler(next() * 6.3, next() * 6.3, next() * 6.3);
}

/**
 * How each die has to be turned before it is thrown, so that it ends with the number that the server has already
 * rolled. Nobody can tell, because the die looks the same whichever of its sides is up.
 */
export function rigged(dice: readonly Die[], ends: readonly Quaternion[]): Quaternion[] {
  return dice.map(({ sides, value }, i) => {
    const all = sidesOf(solid(sides));
    const wanted = all.find(({ number }) => number === value)!;
    return turnFrom(wanted, sideTowards(all, ends[i], UP));
  });
}
