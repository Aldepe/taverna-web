import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, lerp } from './curves';
import { angleOf } from './horse';
import { facing, type Joint, type Puppet, reach } from './puppet';

/** What the knight is doing. */
export interface Stance {
  /** How much the body leans forward, in radians. */
  lean: number;
  /** Where the eyes look and where the dragon is. */
  foe: Vector3;
  /** The lance goes from upright, 0, to ready to strike, 1. */
  charge: number;
  /** The shield goes from the side, 0, to the front, 1. */
  guard: number;
  /** How strong something pushes the shield, from 0 to 1. */
  push: number;
}

const UPRIGHT = new Vector3(0.3, 1, 0.12).normalize();
const FORWARD = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** The knight, who rides the horse and moves with it. */
export class Knight {
  private readonly body: Joint[];
  private readonly right: Joint[];
  private readonly left: Joint[];
  private readonly legs: Joint[][];
  private readonly shield: Joint;
  private readonly lance: Joint;

  constructor(
    readonly puppet: Puppet,
    private readonly saddle: Joint,
  ) {
    const joints = (...names: string[]) => names.map((name) => puppet.joint(name));
    this.body = joints('hips', 'waist', 'chest', 'neck', 'head');
    this.right = joints('armR', 'forearmR', 'handR');
    this.left = joints('armL', 'forearmL', 'handL');
    this.legs = [joints('thighR', 'shinR', 'footR'), joints('thighL', 'shinL', 'footL')];
    [this.shield, this.lance] = joints('shield', 'lance');
  }

  ride({ lean, foe, charge, guard, push }: Stance): void {
    const { saddle } = this;
    const [hips, waist, chest, neck, head] = this.body;
    // The horse goes up and down, and the back of the knight takes most of it away.
    const sway = angleOf(saddle);
    saddle.carry(hips.rest, hips.at);
    hips.turn.setFromEuler(new Euler(0, 0, sway * 0.7 - lean * 0.35));
    const upright = new Quaternion().setFromEuler(
      new Euler(0.05 * guard, -0.3 * charge + 0.35 * guard, sway * 0.22 - lean + push * 0.12),
    );
    waist.follow();
    waist.turn.slerp(upright, 0.5);
    chest.follow();
    chest.turn.copy(upright);
    neck.follow();
    const eyes = new Vector3(0.2, 0.13, 0).applyQuaternion(chest.turn).add(neck.at);
    // Nobody can turn the head all the way round.
    const seen = foe.clone().sub(eyes).applyQuaternion(chest.turn.clone().invert());
    const side = clamp(Math.atan2(-seen.z, seen.x), -1.1, 1.1);
    const up = clamp(Math.atan2(seen.y, Math.hypot(seen.x, seen.z)), -0.35, 0.5);
    const gaze = chest.turn
      .clone()
      .multiply(new Quaternion().setFromEuler(new Euler(0, side, up, 'YZX')));
    neck.turn.slerp(gaze, 0.4);
    head.follow();
    head.turn.copy(chest.turn).slerp(gaze, 0.75);
    for (const [thigh, shin, foot] of this.legs) {
      saddle.carry(thigh.rest, thigh.at);
      thigh.turn.copy(saddle.turn);
      shin.follow();
      foot.follow();
    }
    this.hold(foe, charge);
    this.cover(foe, guard, push);
  }

  /** The point of the lance. */
  point(into = new Vector3()): Vector3 {
    return into.set(2.72, 0, 0).applyQuaternion(this.lance.turn).add(this.lance.at);
  }

  /** The direction of the lance. */
  thrust(into = new Vector3()): Vector3 {
    return into.copy(FORWARD).applyQuaternion(this.lance.turn);
  }

  /** The middle of the shield. */
  boss(into = new Vector3()): Vector3 {
    return into.copy(this.shield.at);
  }

  private hold(foe: Vector3, charge: number): void {
    const [arm, forearm, hand] = this.right;
    const [, , chest] = this.body;
    const low = this.saddle.carry(new Vector3(0.37, 1.83, 0.42));
    const high = chest.carry(new Vector3(0.24, 1.92, 0.33));
    const grip = low.lerp(high, charge);
    const aim = foe.clone().sub(grip).normalize();
    const way = UPRIGHT.clone().lerp(aim, charge).normalize();
    const { lance } = this;
    lance.turn.setFromUnitVectors(FORWARD, way);
    // The wrist is a little behind the point where the hand closes.
    const back = hand.rest.clone().sub(lance.rest);
    const turned = lance.turn.clone().slerp(chest.turn, 0.35);
    const wrist = back.applyQuaternion(turned).add(grip);
    reach(arm, forearm, hand, wrist, new Vector3(-0.75, lerp(-0.5, 0.05, charge), 0.75));
    hand.turn.copy(turned);
    lance.at.copy(grip);
  }

  private cover(foe: Vector3, guard: number, push: number): void {
    const [arm, forearm, hand] = this.left;
    const [, , chest] = this.body;
    const { shield } = this;
    const reins = this.saddle.carry(new Vector3(0.36, 1.8, -0.26));
    const front = chest.carry(new Vector3(0.5 - 0.09 * push, 2.14, 0.08));
    const to = reins.lerp(front, guard);
    reach(arm, forearm, hand, to, new Vector3(-0.35, -0.6, -0.8));
    hand.turn.copy(forearm.turn);
    shield.follow();
    if (guard > 0) {
      // Its painted side, which is the left one at rest, looks at the dragon.
      // A little towards us as well, or we would only see its edge.
      const threat = foe
        .clone()
        .sub(to)
        .normalize()
        .add(new Vector3(0, -0.1, 0.62))
        .normalize();
      const across = UP.clone().cross(threat).normalize();
      const turn = facing(across.clone().negate(), threat.clone().negate());
      const at = to.clone().addScaledVector(threat, 0.1);
      at.y -= 0.02;
      shield.turn.slerp(turn, guard);
      shield.at.lerp(at, guard);
    }
  }
}
