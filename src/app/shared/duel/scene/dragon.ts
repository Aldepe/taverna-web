import { Euler, Object3D, Quaternion, Vector3, Vector4 } from 'three';
import { clamp, lerp, smooth } from './curves';
import { facing, type Joint, type Puppet } from './puppet';

/** What the dragon is doing. */
export interface Flight {
  at: Vector3;
  turn: Quaternion;
  /** The turn it had some seconds before. The tail always goes after the body. */
  before: (seconds: number) => Quaternion;
  /** The beat of the wings, in whole beats, and how strong it is, from 0 to 1. */
  beat: number;
  effort: number;
  /** The wings go from folded, 0, to open, 1. */
  spread: number;
  look: Vector3;
  /** How much it draws its neck back, like a swan. */
  arch: number;
  /** The mouth goes from closed, 0, to open, 1. */
  jaw: number;
  /** The claws go from tucked, 0, to ready to grab, 1. */
  claws: number;
  /** The fire goes up the neck, from the belly, 0, to the mouth, 1, and it shines through the skin. */
  fire: number;
  glow: number;
}

const DEGREES = Math.PI / 180;
const SIDES = [
  ['R', 1],
  ['L', -1],
] as const;
/** How much of the way from the body to the head each joint of the neck has already turned, and its curve. */
const NECK_TURN = [0.08, 0.2, 0.36, 0.54, 0.72, 0.88, 1];
const NECK_ARCH = [26, 46, 52, 40, 20, 4, 0];

const turned = (x: number, y: number, z: number) =>
  new Quaternion().setFromEuler(new Euler(x * DEGREES, y * DEGREES, z * DEGREES, 'YZX'));

export class Dragon {
  /** Takes the whole figure where it has to be. */
  readonly body = new Object3D();
  /** The place that glows inside, in the space where it was sculpted, and how strong. */
  readonly ember = { value: new Vector4(0, 0, 0, 14) };
  readonly glow = { value: 0 };
  /** How much the air fills the wings, in metres. */
  readonly swell = { value: 0 };

  private readonly trunk: Joint[];
  private readonly neck: Joint[];
  private readonly mouth: Joint[];
  private readonly tail: Joint[];

  constructor(
    readonly puppet: Puppet,
    readonly size: number,
  ) {
    const joints = (...names: string[]) => names.map((name) => puppet.joint(name));
    this.trunk = joints('waist', 'chest', 'hips');
    this.neck = joints('neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'neck6', 'head');
    this.mouth = joints('jaw', 'tongue');
    this.tail = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => puppet.joint(`tail${n}`));
    this.body.scale.setScalar(size);
  }

  fly(flight: Flight): void {
    const { body, trunk } = this;
    const { at, turn, beat, effort, arch, fire } = flight;
    const phase = beat * Math.PI * 2;
    // Every beat pushes the body up, a little after the wings start to go down.
    body.position.copy(at);
    body.position.y -= Math.cos(phase - 0.9) * 0.16 * effort * this.size;
    body.quaternion.copy(turn);
    body.updateMatrixWorld();

    const [waist, chest, hips] = trunk;
    const heave = Math.sin(phase - 0.4) * 5 * effort;
    waist.place(waist.rest.x, waist.rest.y, 0, 0);
    chest.follow(turned(0, 0, heave * 0.8 + 4));
    hips.follow(turned(0, 0, -heave - 4));
    this.turnTail(flight, phase);
    this.turnNeck(flight);
    for (const [side, sign] of SIDES) {
      this.beatWing(side, sign, flight, phase);
      this.moveLegs(side, sign, flight, phase);
    }
    const deep = fire * (this.neck.length - 1);
    const n = clamp(Math.floor(deep), 0, this.neck.length - 2);
    const glows = this.neck[n].rest.clone().lerp(this.neck[n + 1].rest, deep - n);
    this.ember.value.set(glows.x, glows.y, glows.z, lerp(9, 22, fire));
    this.glow.value = flight.glow;
    this.swell.value = 0.17 * Math.sin(phase) * effort + 0.03 + arch * 0.02;
  }

  /** Where the fire comes out and where it goes. */
  breath(): { from: Vector3; way: Vector3 } {
    const head = this.neck[6];
    const from = head.carry(new Vector3(2.62, 0.93, 0)).applyMatrix4(this.body.matrixWorld);
    const way = new Vector3(1, -0.2, 0)
      .applyQuaternion(head.turn)
      .applyQuaternion(this.body.quaternion);
    return { from, way: way.normalize() };
  }

  private turnNeck({ look, arch, jaw }: Flight): void {
    const { neck, body } = this;
    const [, chest] = this.trunk;
    const target = body.worldToLocal(look.clone());
    const head = neck[6];
    // The place of the head depends on where it looks, and the other way round, so it is done twice.
    for (let round = 0; round < 3; round++) {
      const way = target.clone().sub(round ? head.at : head.rest);
      const gaze = facing(way, new Vector3(0, 0, 1));
      // It looks along its nose, which in the sculpture goes a little down.
      gaze.multiply(turned(0, 0, 8));
      const angle = gaze.angleTo(chest.turn);
      const most = 125 * DEGREES;
      const wanted = angle > most ? chest.turn.clone().slerp(gaze, most / angle) : gaze;
      neck.forEach((joint, i) => {
        joint.follow();
        joint.turn
          .copy(chest.turn)
          .slerp(wanted, NECK_TURN[i])
          .multiply(turned(0, 0, NECK_ARCH[i] * arch));
      });
    }
    const [low, tongue] = this.mouth;
    low.follow(turned(0, 0, lerp(23, -8, jaw)));
    tongue.follow(turned(0, 0, 10 * jaw));
  }

  private turnTail({ before, turn }: Flight, phase: number): void {
    const back = turn.clone().invert();
    this.tail.forEach((joint, i) => {
      joint.follow();
      const late = back.clone().multiply(before(0.07 * (i + 1)));
      const wave = phase * 0.5 - i * 0.62;
      const wide = 3 + i * 2.6;
      joint.turn
        .copy(late)
        .slerp(new Quaternion(), 0.25)
        .multiply(turned(0, Math.sin(wave) * wide, Math.cos(phase - i * 0.55) * wide * 0.45 - 5));
    });
  }

  private beatWing(side: string, sign: number, { spread, effort }: Flight, phase: number): void {
    const { puppet } = this;
    const joint = (name: string) => puppet.joint(name + side);
    // Down with the wing open, and up with it a little folded, to have less air against it.
    const stroke = Math.cos(phase) * 40 * effort + 8;
    const rising = Math.max(0, -Math.sin(phase + 0.35)) * effort;
    const fold = clamp(1 - spread + rising * 0.42, 0, 1);
    const twist = Math.sin(phase) * -13 * effort;
    joint('wing').follow(turned(-sign * lerp(stroke, 30, 1 - spread), -sign * 52 * fold, twist));
    joint('ulna').follow(
      turned(-sign * Math.cos(phase - 0.55) * 11 * effort, sign * 96 * fold, twist * 0.4),
    );
    const late = Math.cos(phase - 1.0) * 15 * effort;
    joint('hand').follow(turned(-sign * late, -sign * 88 * fold, 0));
    [0, 1, 2, 3].forEach((n) => {
      // The fingers close one over another like a fan, and their ends bend against the air.
      const close = [-62, -38, -18, 0][n] * smooth(0.1, 1, fold);
      const bend = -Math.sin(phase - 0.5) * effort;
      joint(`finger${n}a`).follow(turned(-sign * bend * 6, sign * close, 0));
      joint(`finger${n}b`).follow(turned(-sign * (bend * 13 - 5), -sign * 5, 0));
      joint(`finger${n}c`).follow(turned(-sign * (bend * 19 - 8), -sign * 8, 0));
    });
  }

  private moveLegs(side: string, sign: number, { claws }: Flight, phase: number): void {
    const joint = (name: string) => this.puppet.joint(name + side);
    const swing = Math.sin(phase - 1 + sign * 0.5) * 4;
    const between = (tucked: number, ready: number) => lerp(tucked, ready, claws) + swing;
    joint('arm').follow(turned(sign * lerp(0, -14, claws), 0, between(-42, 38)));
    joint('forearm').follow(turned(0, 0, between(-58, 22)));
    joint('paw').follow(turned(0, 0, between(-50, 34)));
    joint('thigh').follow(turned(sign * lerp(4, -10, claws), 0, between(-62, 12)));
    joint('shin').follow(turned(0, 0, between(-6, 26)));
    joint('foot').follow(turned(0, 0, between(-52, 16)));
  }
}
