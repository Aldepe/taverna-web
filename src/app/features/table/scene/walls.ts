import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { WallView } from '../../../core/api/models';
import { Place } from '../../../shared/geometry/grid';

/** In squares. */
const WIDE = 0.1;
const HIGH = 0.95;
const FLAT = 0.02;

const COLOURS = {
  wall: new Color('#2b5fd9'),
  door: new Color('#c98416'),
  open: new Color('#3d9a4b'),
  marked: new Color('#d3281c'),
};
const UP = new Vector3(0, 1, 0);

type Ends = Pick<WallView, 'fromX' | 'fromY' | 'toX' | 'toY' | 'door' | 'open'>;

/** What stops the eyes of the characters. Only the DM sees it, flat on the page and standing on the table. */
export class Walls {
  readonly group = new Group();
  private mesh?: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  private readonly paint = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  private walls: ReadonlyMap<string, WallView> = new Map();
  private sketched: readonly Ends[] = [];
  private marked?: string;

  constructor(private readonly toWorld: (place: Place) => { x: number; z: number }) {}

  show(walls: ReadonlyMap<string, WallView>): void {
    this.walls = walls;
    this.build();
  }

  /** The ones that are being made. */
  sketch(ends: readonly Ends[] = []): void {
    this.sketched = ends;
    this.build();
  }

  /** The one that would be taken away. */
  mark(id?: string): void {
    if (this.marked !== id) {
      this.marked = id;
      this.build();
    }
  }

  /** The squares can have another size now. */
  settle(): void {
    this.build();
  }

  set standing(amount: number) {
    this.group.scale.y = FLAT + (HIGH - FLAT) * amount;
    this.paint.opacity = 0.92 - 0.42 * amount;
  }

  dispose(): void {
    this.mesh?.dispose();
    this.box.dispose();
    this.paint.dispose();
  }

  private build(): void {
    const all = [...this.walls.values(), ...this.sketched];
    const mesh = this.withRoomFor(all.length);
    if (!mesh) {
      return;
    }
    const [at, turn, size, matrix] = [
      new Vector3(),
      new Quaternion(),
      new Vector3(),
      new Matrix4(),
    ];
    all.forEach((wall, i) => {
      const from = this.toWorld({ x: wall.fromX, y: wall.fromY });
      const to = this.toWorld({ x: wall.toX, y: wall.toY });
      const [dx, dz] = [to.x - from.x, to.z - from.z];
      at.set((from.x + to.x) / 2, 0.01, (from.z + to.z) / 2);
      turn.setFromAxisAngle(UP, -Math.atan2(dz, dx));
      // A bit longer, so that there is no gap at the corners.
      size.set(Math.hypot(dx, dz) + WIDE, 1, wall.door ? WIDE * 1.6 : WIDE);
      mesh.setMatrixAt(i, matrix.compose(at, turn, size));
      const isMarked = this.marked !== undefined && 'id' in wall && wall.id === this.marked;
      const kind = isMarked ? 'marked' : !wall.door ? 'wall' : wall.open ? 'open' : 'door';
      mesh.setColorAt(i, COLOURS[kind]);
    });
    mesh.count = all.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }

  private withRoomFor(many: number): InstancedMesh<BoxGeometry, MeshBasicMaterial> | undefined {
    if (many > (this.mesh?.instanceMatrix.count ?? 0)) {
      if (this.mesh) {
        this.group.remove(this.mesh);
        this.mesh.dispose();
      }
      this.mesh = new InstancedMesh(this.box, this.paint, Math.max(64, many * 2));
      this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 8;
      this.group.add(this.mesh);
    }
    return this.mesh;
  }
}
