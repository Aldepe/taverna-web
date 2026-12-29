import {
  type BufferGeometry,
  DetachedBindMode,
  type Material,
  Matrix4,
  Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector3,
} from 'three';
import { clamp } from './curves';

const ONE = new Vector3(1, 1, 1);
const BACKWARDS = new Vector3(0, 0, 1);

/** A joint of a figure. In the rest position nothing is turned, so only the differences have to be said. */
export class Joint {
  readonly at = new Vector3();
  readonly turn = new Quaternion();

  constructor(
    readonly name: string,
    readonly rest: Vector3,
    readonly parent?: Joint,
  ) {
    this.at.copy(rest);
  }

  /** Goes where its parent takes it, and turns a little more than it. */
  follow(more?: Quaternion): this {
    const { parent } = this;
    if (parent) {
      this.at.copy(this.rest).sub(parent.rest).applyQuaternion(parent.turn).add(parent.at);
      this.turn.copy(parent.turn);
    }
    if (more) {
      this.turn.multiply(more);
    }
    return this;
  }

  /** The same, turning only in the plane that is seen from the side. */
  bend(angle: number): this {
    return this.follow(TURN.setFromAxisAngle(BACKWARDS, angle));
  }

  /** Puts it somewhere, looking in some direction in the plane that is seen from the side. */
  place(x: number, y: number, z: number, angle: number): this {
    this.at.set(x, y, z);
    this.turn.setFromAxisAngle(BACKWARDS, angle);
    return this;
  }

  /** Where a point that moves with this joint is now. */
  carry(rest: Vector3, into = new Vector3()): Vector3 {
    return into.copy(rest).sub(this.rest).applyQuaternion(this.turn).add(this.at);
  }
}

const TURN = new Quaternion();

/** Bends an arm to get its hand to a place, with the elbow towards some side. The hand keeps its own direction. */
export function reach(arm: Joint, forearm: Joint, hand: Joint, to: Vector3, side: Vector3): void {
  arm.follow();
  const upper = arm.rest.distanceTo(forearm.rest);
  const lower = forearm.rest.distanceTo(hand.rest);
  const along = to.clone().sub(arm.at);
  const far = clamp(along.length(), Math.abs(upper - lower) + 0.001, (upper + lower) * 0.998);
  along.normalize();
  const out = side.clone().addScaledVector(along, -side.dot(along)).normalize();
  const cosine = clamp((upper ** 2 + far ** 2 - lower ** 2) / (2 * upper * far), -1, 1);
  const elbow = arm.at
    .clone()
    .addScaledVector(along, cosine * upper)
    .addScaledVector(out, Math.sqrt(1 - cosine ** 2) * upper);
  const wrist = arm.at.clone().addScaledVector(along, far);
  const hinge = out.clone().cross(along);
  const restHinge = forearm.rest
    .clone()
    .sub(arm.rest)
    .cross(hand.rest.clone().sub(forearm.rest))
    .normalize();
  aim(arm, forearm.rest, elbow, restHinge, hinge);
  forearm.at.copy(elbow);
  aim(forearm, hand.rest, wrist, restHinge, hinge);
  hand.at.copy(wrist);
}

/** Turns a joint so that its next one gets to a place, keeping its hinge where it has to be. */
function aim(joint: Joint, next: Vector3, to: Vector3, restHinge: Vector3, hinge: Vector3): void {
  joint.turn
    .copy(facing(to.clone().sub(joint.at), hinge))
    .multiply(facing(next.clone().sub(joint.rest), restHinge).invert());
}

/** The turn of something whose x axis looks in one direction and whose z axis is as near as possible to another one. */
export function facing(x: Vector3, z: Vector3): Quaternion {
  const first = x.clone().normalize();
  const second = z.clone().cross(first).normalize();
  const third = first.clone().cross(second);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(first, second, third));
}

/** A figure moved joint by joint, like a puppet, instead of playing a recorded animation. */
export class Puppet {
  /** The solid parts and, if it has them, the thin ones. */
  readonly meshes: SkinnedMesh[];
  private readonly joints = new Map<string, Joint>();
  private readonly strings: Strings;

  constructor(model: Object3D) {
    const found = model.getObjectsByProperty('isSkinnedMesh', true) as SkinnedMesh[];
    const { skeleton } = found[0];
    skeleton.bones.forEach((bone, i) => {
      const rest = new Vector3().setFromMatrixPosition(skeleton.boneInverses[i]).negate();
      const parent = bone.parent ? this.joints.get(bone.parent.name) : undefined;
      this.joints.set(bone.name, new Joint(bone.name, rest, parent));
    });
    this.strings = new Strings([...this.joints.values()], skeleton);
    this.meshes = found;
  }

  /** A new mesh that moves with the joints. */
  hang(geometry: BufferGeometry, material: Material): SkinnedMesh {
    const mesh = new SkinnedMesh(geometry, material);
    mesh.bindMode = DetachedBindMode;
    mesh.bind(this.strings, new Matrix4());
    // Its bones take it far from the box that was measured at rest.
    mesh.frustumCulled = false;
    return mesh;
  }

  joint(name: string): Joint {
    const found = this.joints.get(name);
    if (!found) {
      throw new Error(`There is no joint called ${name}`);
    }
    return found;
  }
}

/** Gives the position of the joints to the graphics card. */
class Strings extends Skeleton {
  private readonly matrix = new Matrix4();
  private readonly back = new Matrix4();

  constructor(
    private readonly joints: Joint[],
    { bones, boneInverses }: Skeleton,
  ) {
    super(bones, boneInverses);
  }

  override update(): void {
    this.joints.forEach(({ at, turn, rest }, i) => {
      this.matrix
        .compose(at, turn, ONE)
        .multiply(this.back.makeTranslation(-rest.x, -rest.y, -rest.z))
        .toArray(this.boneMatrices!, i * 16);
    });
    if (this.boneTexture) {
      this.boneTexture.needsUpdate = true;
    }
  }
}
