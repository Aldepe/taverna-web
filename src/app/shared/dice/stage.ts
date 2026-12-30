import {
  ACESFilmicToneMapping,
  BackSide,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { bodyOf, GOLD, skinOf } from './enamel';
import { Die, facing } from './solids';
import { NUMBERS, rigged, Room, simulate, Throw } from './throwing';

const FIELD = 26;
const SHADE = 0.42;
/** Between stopping and going up to be read, and how long that takes, in seconds. */
const WAIT = 0.22;
const LIFT = 0.55;
/** Everything else goes at the same time, however many there are. */
const PIXELS = 2;

/** The light of a room with candles at the sides and a dark ceiling, so that what looks up keeps its colour. */
function hall(): Scene {
  const scene = new Scene();
  const walls = new MeshBasicMaterial({ color: '#3a2f28', side: BackSide });
  scene.add(new Mesh(new SphereGeometry(30, 24, 16), walls));
  const lamp = (
    at: [number, number, number],
    size: [number, number],
    colour: string,
    power: number,
  ) => {
    const light = new MeshBasicMaterial({
      color: new Color(colour).multiplyScalar(power),
      side: DoubleSide,
    });
    const mesh = new Mesh(new PlaneGeometry(...size), light);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  lamp([-14, 11, -10], [12, 7], '#fff0cf', 9);
  lamp([15, 7, 6], [9, 9], '#ffd9a0', 5);
  lamp([2, 6, 17], [14, 4], '#dfe9ff', 3.2);
  lamp([8, 10, -15], [8, 4], '#ffffff', 5);
  lamp([-12, 3, 12], [6, 6], '#ffcf8a', 3);
  return scene;
}

interface Playing {
  thrown: Throw;
  rig: Quaternion[];
  lifted: { place: Vector3; turn: Quaternion }[];
  scale: number;
}

/** A window with dice in it, over whatever is behind. It looks straight down. */
export class DiceStage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD, 1, 1, 200);
  private readonly sun = new DirectionalLight('#fff3da', 2.3);
  private readonly shade = new ShadowMaterial({ opacity: SHADE });
  private meshes: Mesh[] = [];
  private frame = 0;
  private stop?: () => void;

  /** The unit is how many pixels of the window there are in one of its measures. A die has about two and a half. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly unit: number,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    const light = new PMREMGenerator(this.renderer);
    this.scene.environment = light.fromScene(hall(), 0.02).texture;
    light.dispose();
    this.camera.up.set(0, 0, -1);
    this.sun.position.set(-9, 22, -8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0006;
    const ground = new Mesh(new PlaneGeometry(120, 120), this.shade);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(this.sun, new HemisphereLight('#fff4e0', '#7a5a30', 0.9), ground);
    this.fit();
  }

  /** The window can have changed since the last time. */
  private fit(): { width: number; depth: number } {
    const [wide, tall] = [this.canvas.clientWidth || 1000, this.canvas.clientHeight || 700];
    this.renderer.setPixelRatio(Math.min(PIXELS, devicePixelRatio));
    this.renderer.setSize(wide, tall, false);
    this.camera.aspect = wide / tall;
    this.camera.position.y = tall / this.unit / 2 / Math.tan((FIELD * Math.PI) / 360);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    const half = Math.max(wide, tall) / this.unit / 2 + 2;
    const box = { left: -half, right: half, top: half, bottom: -half, near: 1, far: 60 };
    Object.assign(this.sun.shadow.camera, box);
    this.sun.shadow.camera.updateProjectionMatrix();
    return { width: wide / this.unit, depth: tall / this.unit };
  }

  /** They roll, and then they go up to be read. The promise is kept when everybody can read them. */
  roll(
    dice: readonly Die[],
    colour: string,
    seed = Math.floor(Math.random() * 1e9),
  ): Promise<void> {
    this.clear();
    const { width, depth } = this.fit();
    const side = seed % 2 ? 1 : -1;
    const room: Room = {
      ...{ width: width - 1, depth: depth - 1 },
      from: [side * (width / 2 - 1.6), depth * (0.1 + 0.2 * ((seed % 7) / 7))],
      strength: 17 + width * 0.55,
    };
    const thrown = simulate(dice, room, seed);
    const it: Playing = {
      ...{ thrown, rig: rigged(dice, thrown.ends) },
      ...this.liftedOf(dice, width, depth),
    };
    this.meshes = dice.map((die) => {
      const mesh = new Mesh(bodyOf(die.sides), [skinOf(die, colour), GOLD]);
      mesh.castShadow = true;
      return mesh;
    });
    this.scene.add(...this.meshes);
    return new Promise((done) => {
      this.stop = done;
      const begin = performance.now();
      const tick = () => {
        const now = (performance.now() - begin) / 1000;
        this.pose(dice, it, now);
        this.renderer.render(this.scene, this.camera);
        if (now < thrown.seconds + WAIT + LIFT) {
          this.frame = requestAnimationFrame(tick);
        } else {
          done();
        }
      };
      tick();
    });
  }

  /** In one or several rows, where the eyes already are, and as big as there is room for. */
  private liftedOf(dice: readonly Die[], width: number, depth: number) {
    const inARow = Math.min(dice.length, Math.max(3, Math.floor(width / 3.4)));
    const rows = Math.ceil(dice.length / inARow);
    const scale = dice.length > 1 ? (rows > 1 ? 1 : 1.25) : 1.7;
    const gap = 2.75 * scale;
    const height = 6;
    const eye = this.camera.position;
    const up = new Vector3(0, 0, -1);
    const lifted = dice.map((die, i) => {
      const row = Math.floor(i / inARow);
      const many = row === rows - 1 ? dice.length - row * inARow : inARow;
      const x = ((i % inARow) - (many - 1) / 2) * gap;
      const place = new Vector3(x, height, depth * 0.06 + (row - (rows - 1) / 2) * gap);
      const towards = eye.clone().sub(place).normalize();
      const head = up.clone().addScaledVector(towards, -up.dot(towards)).normalize();
      return { place, turn: facing(die, towards, head) };
    });
    return { lifted, scale };
  }

  private pose(dice: readonly Die[], { thrown, rig, lifted, scale }: Playing, now: number): void {
    const { frames, steps, seconds } = thrown;
    const lift = Math.min(1, Math.max(0, (now - seconds - WAIT) / LIFT));
    const eased = 1 - (1 - lift) ** 3;
    // The further from the table, the less of it there is.
    this.shade.opacity = SHADE * (1 - 0.72 * eased);
    const at = Math.min((now / seconds) * steps, steps - 1);
    const read = (step: number, i: number) => {
      const from = (Math.min(step, steps - 1) * dice.length + i) * NUMBERS;
      return {
        place: new Vector3().fromArray(frames, from),
        turn: new Quaternion().fromArray(frames, from + 3),
      };
    };
    this.meshes.forEach((mesh, i) => {
      const [before, after] = [read(Math.floor(at), i), read(Math.floor(at) + 1, i)];
      mesh.position
        .copy(before.place)
        .lerp(after.place, at % 1)
        .lerp(lifted[i].place, eased);
      mesh.position.y += Math.sin(eased * Math.PI) * 1.4;
      mesh.quaternion
        .copy(before.turn)
        .slerp(after.turn, at % 1)
        .multiply(rig[i])
        .slerp(lifted[i].turn, eased);
      const size = scale * (dice[i].dropped ? 0.66 : 1);
      mesh.scale.setScalar(1 + (size - 1) * eased);
    });
  }

  clear(): void {
    cancelAnimationFrame(this.frame);
    this.stop?.();
    this.stop = undefined;
    this.scene.remove(...this.meshes);
    this.meshes = [];
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.clear();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
