import {
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type IUniform,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBADepthPacking,
  SRGBColorSpace,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { Mark } from '../../../core/api/models';
import { type Mood } from '../../../shared/scene/mood';
import { clamp, mix, overshoot } from '../../../shared/scene/motion';
import { drawingOf, SHAPES } from '../../../shared/world/marks';

/** A place on the map, as the scene understands it. */
export interface Stand {
  id: string;
  mark: Exclude<Mark, 'REGION'>;
  x: number;
  z: number;
  /** From 1 to 3. */
  size: number;
  /** The players do not see it. */
  hidden: boolean;
}

const MOST = 512;
const [COLUMNS, ROWS] = [4, 4];
/** Each drawing with some paper around it, in pixels. */
const CELL = { width: 464, height: 448 };
const PAPER = 12;
/** How wide each one is, in squares, when it is painted on the map and when it stands on the table. */
const FLAT = [0.72, 1.02, 1.4];
const TALL = [1.35, 1.85, 2.5];
/** How long it takes to appear, and how long one waits for the one before. */
const APPEARS = 0.55;
const NEXT = 0.05;

const DEPTH = 0.32;
const OF_THE_CELL = /* glsl */ `
#include <uv_vertex>
vMapUv = (uv + cell) / vec2(${COLUMNS}.0, ${ROWS}.0);`;

/** Their places on the picture of all of them. */
const seatOf = (mark: Stand['mark']): [number, number] => {
  const i = SHAPES.indexOf(mark);
  return [i % COLUMNS, ROWS - 1 - Math.floor(i / COLUMNS)];
};

/**
 * The places of the map. On the page they are painted on it, and on the table they stand up like the ones of a book with
 * pop-ups: each drawing has some paper around it that only shows then.
 */
export class Cutouts {
  readonly group = new Group();
  private readonly mesh: InstancedMesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly feet: InstancedMesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly seats = new InstancedBufferAttribute(new Float32Array(2 * MOST), 2);
  /** How much each one shines, and how much it is there. */
  private readonly dress = new InstancedBufferAttribute(new Float32Array(2 * MOST), 2);
  private readonly uniforms = { stand: { value: 0 } } satisfies Record<string, IUniform>;
  private readonly picture: CanvasTexture;
  private readonly ready: Promise<void>;

  private stands: readonly Stand[] = [];
  /** How long each one has been here. It begins under zero for the ones that still have to wait. */
  private readonly ages = new Map<string, number>();
  private chosen?: string;
  private lit?: string;
  private readonly shine = new Map<string, number>();
  private grown = 0;

  constructor(mood: Mood) {
    const canvas = document.createElement('canvas');
    canvas.width = CELL.width * COLUMNS;
    canvas.height = CELL.height * ROWS;
    this.picture = new CanvasTexture(canvas);
    this.picture.colorSpace = SRGBColorSpace;
    this.picture.anisotropy = 8;
    this.ready = this.draw(canvas);
    const plane = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    plane.setAttribute('cell', this.seats);
    plane.setAttribute('dress', this.dress);
    const material = mood.light(
      new MeshStandardMaterial({
        ...{ map: this.picture, roughness: 0.95, envMapIntensity: 0.3 },
        // The shadows are only of what is drawn, and they look at this number.
        ...{ side: DoubleSide, transparent: true, alphaTest: DEPTH },
      }),
      (shader) => this.dressUp(shader),
    );
    this.mesh = new InstancedMesh(plane, material, MOST);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const shade = new MeshDepthMaterial({
      ...{ depthPacking: RGBADepthPacking, map: this.picture, alphaTest: DEPTH, side: DoubleSide },
    });
    shade.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 cell;')
        .replace('#include <uv_vertex>', OF_THE_CELL);
    };
    this.mesh.customDepthMaterial = shade;
    this.feet = new InstancedMesh(
      new PlaneGeometry(0.44, 0.13).rotateX(-Math.PI / 2).translate(0, 0, 0.06),
      mood.light(
        new MeshStandardMaterial({ color: '#fff3d8', roughness: 1, envMapIntensity: 0.3 }),
      ),
      MOST,
    );
    this.feet.receiveShadow = true;
    for (const each of [this.mesh, this.feet]) {
      each.instanceMatrix.setUsage(DynamicDrawUsage);
      each.count = 0;
      each.frustumCulled = false;
    }
    this.mesh.renderOrder = 4;
    this.group.add(this.feet, this.mesh);
  }

  /** The drawings take a moment to be painted. */
  get painted(): Promise<void> {
    return this.ready;
  }

  /** The ones that were not there appear one after the other, unless there is no time for that. */
  set(stands: readonly Stand[], atOnce: boolean, waits: (stand: Stand) => number = () => 0): void {
    // The ones at the back go first, because the ones in front can be over them.
    this.stands = [...stands].sort((a, b) => a.z - b.z || a.x - b.x).slice(0, MOST);
    const now = new Set(stands.map(({ id }) => id));
    [...this.ages.keys()].filter((id) => !now.has(id)).forEach((id) => this.ages.delete(id));
    let next = 0;
    for (const stand of [...this.stands].sort((a, b) => a.x - b.x)) {
      if (!this.ages.has(stand.id)) {
        this.ages.set(stand.id, atOnce ? APPEARS : -waits(stand) - NEXT * next++);
      }
    }
    this.stands.forEach(({ mark }, i) => this.seats.setXY(i, ...seatOf(mark)));
    this.seats.needsUpdate = true;
    this.mesh.count = this.feet.count = this.stands.length;
  }

  hasAppeared(id: string): boolean {
    return (this.ages.get(id) ?? 1) > 0;
  }

  /** The one that is open, and the one under the mouse. */
  light(chosen?: string, lit?: string): void {
    Object.assign(this, { chosen, lit });
  }

  /** How wide and how high one is now, in squares. */
  sizeOf(size: number): { width: number; height: number } {
    const width = this.widthOf(size);
    return { width, height: (width * CELL.height) / CELL.width };
  }

  private widthOf(size: number): number {
    const stand = this.uniforms.stand.value;
    return mix(FLAT[size - 1], TALL[size - 1], stand) * this.grown;
  }

  /**
   * How much they are standing goes from 0 to 1. When the map is far they are bigger than what they should, and when it is
   * near they are smaller, so that one can always see both them and what is around them.
   */
  advance(seconds: number, standing: number, grown: number, still: boolean): boolean {
    this.grown = grown;
    this.uniforms.stand.value = standing;
    const matrix = new Matrix4();
    const [turn, scale] = [new Matrix4(), new Matrix4()];
    let moving = false;
    const many = this.stands.length;
    this.stands.forEach(({ id, x, z, size, hidden }, i) => {
      const age = still ? APPEARS : Math.min(APPEARS, this.ages.get(id)! + seconds);
      this.ages.set(id, age);
      const goal = id === this.chosen ? 1 : id === this.lit ? 0.55 : 0;
      const before = this.shine.get(id) ?? 0;
      const shine = still ? goal : before + clamp(goal - before, -seconds * 5, seconds * 5);
      this.shine.set(id, shine);
      moving ||= age < APPEARS || shine !== goal;
      const here = age <= 0 ? 0 : overshoot(age / APPEARS);
      // They stand up one after the other.
      const order = many > 1 ? i / (many - 1) : 0;
      const up = clamp(standing * 1.7 - order * 0.7, 0, 1);
      const lean = (up ? overshoot(up) - 1 : -1) * (Math.PI / 2);
      const { width, height } = this.sizeOf(size);
      const big = here * (1 + 0.08 * shine);
      scale.makeScale(width * big, height * big, 1);
      turn.makeRotationX(lean);
      matrix
        .makeTranslation(x, mix(0.02, 0.012, up), z)
        .multiply(turn)
        .multiply(scale);
      this.mesh.setMatrixAt(i, matrix);
      this.dress.setXY(i, shine, hidden ? 0.72 : 1);
      matrix.makeTranslation(x, 0.016, z).multiply(scale.makeScale(width * up, 1, width * up));
      this.feet.setMatrixAt(i, matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = this.feet.instanceMatrix.needsUpdate = true;
    this.dress.needsUpdate = true;
    this.feet.visible = standing > 0.01;
    this.mesh.castShadow = standing > 0.01;
    return moving;
  }

  dispose(): void {
    this.picture.dispose();
    for (const each of [this.mesh, this.feet]) {
      each.geometry.dispose();
      each.material.dispose();
      each.dispose();
    }
    this.mesh.customDepthMaterial?.dispose();
  }

  private dressUp(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 cell, dress;\nvarying vec2 vDress;',
      )
      .replace('#include <uv_vertex>', `${OF_THE_CELL}\nvDress = dress;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float stand;\nvarying vec2 vDress;')
      .replace(
        '#include <alphatest_fragment>',
        /* glsl */ `
// The paper around the drawing is half transparent in the picture, so it can be there or not.
float soft = max(fwidth(diffuseColor.a), 0.002);
float drawing = smoothstep(0.8 - soft, 0.8 + soft, diffuseColor.a);
float paper = smoothstep(${DEPTH} - soft, ${DEPTH} + soft, diffuseColor.a);
vec3 gold = mix(vec3(1.0, 0.55, 0.09), vec3(1.0, 0.78, 0.34), stand);
diffuseColor.rgb = mix(mix(diffuseColor.rgb, gold, vDress.x), diffuseColor.rgb, drawing);
diffuseColor.a = mix(drawing, paper, max(smoothstep(0.0, 0.35, stand), vDress.x)) * vDress.y;
if (diffuseColor.a < 0.02) discard;`,
      );
  }

  /** All of them in only one picture, so that the graphics card does not have to change it. */
  private async draw(canvas: HTMLCanvasElement): Promise<void> {
    const brush = canvas.getContext('2d')!;
    const images = await Promise.all(
      SHAPES.map(async (mark) => {
        const image = new Image();
        image.src = `data:image/svg+xml,${encodeURIComponent(drawingOf(mark))}`;
        await image.decode();
        return image;
      }),
    );
    images.forEach((image, i) => {
      const x = (i % COLUMNS) * CELL.width + (CELL.width - image.width) / 2;
      const y = Math.floor(i / COLUMNS) * CELL.height + CELL.height - image.height - 4;
      brush.drawImage(cutOut(image), x - PAPER, y - PAPER);
    });
    this.picture.needsUpdate = true;
  }
}

/** A drawing with some paper left around it, as whoever cuts it out with scissors does. */
function cutOut(image: HTMLImageElement): HTMLCanvasElement {
  const width = image.width + 2 * PAPER;
  const height = image.height + 2 * PAPER;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const brush = canvas.getContext('2d')!;
  const ROUND = 28;
  for (let i = 0; i < ROUND; i++) {
    const angle = (i / ROUND) * 2 * Math.PI;
    const [x, y] = [Math.cos(angle), Math.sin(angle)].map((way) => PAPER * (1 + 0.9 * way));
    brush.drawImage(image, x, y);
  }
  brush.globalCompositeOperation = 'source-in';
  brush.fillStyle = '#fff6df';
  brush.fillRect(0, 0, width, height);
  // Half of it, to tell it apart from the drawing.
  const half = brush.getImageData(0, 0, width, height);
  for (let i = 3; i < half.data.length; i += 4) {
    half.data[i] *= 0.6;
  }
  brush.putImageData(half, 0, 0);
  brush.globalCompositeOperation = 'source-over';
  brush.drawImage(image, PAPER, PAPER);
  return canvas;
}
