import {
  type BufferGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cross } from './cross';
import { type Mood } from '../../../shared/scene/mood';
import { overshoot } from '../../../shared/scene/motion';
import { disc, ring, turned } from '../../../shared/scene/shapes';

const WIDE = 0.82;
const HIGH = 1.06;
/** How thick the base is. The plate stands on it. */
const BASE = 0.1;
/** Up to where a figure of one square goes. */
export const TALL = BASE + HIGH + 0.03;

/** What all the figures are made of. They are made once, for a token of one square. */
export class Workshop {
  readonly base: BufferGeometry;
  readonly enamel = ring(0.253, 0.421, BASE);
  readonly plate: BufferGeometry;
  readonly front: BufferGeometry;
  readonly shade = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private readonly materials = new Map<string, MeshStandardMaterial>();

  constructor(readonly mood: Mood) {
    const r = 0.442;
    const side = turned([
      ...([
        [0, 0],
        [r * 0.93, 0],
        [r * 0.985, 0.012],
        [r, 0.03],
      ] as [number, number][]),
      ...([
        [r, BASE - 0.03],
        [r * 0.985, BASE - 0.008],
        [r * 0.95, BASE],
      ] as [number, number][]),
    ]);
    // In one piece, because with many figures what takes long is how many things there are to draw.
    this.base = mergeGeometries([side, disc(0.258, BASE)]);
    const arch = new Shape();
    arch.moveTo(-WIDE / 2, 0);
    arch.lineTo(WIDE / 2, 0);
    arch.lineTo(WIDE / 2, HIGH - WIDE / 2);
    arch.absarc(0, HIGH - WIDE / 2, WIDE / 2, 0, Math.PI, false);
    arch.lineTo(-WIDE / 2, 0);
    this.plate = new ExtrudeGeometry(arch, {
      depth: 0.05,
      bevelSize: 0.022,
      bevelThickness: 0.02,
      bevelSegments: 3,
      curveSegments: 40,
    }).translate(0, 0, -0.03);
    this.front = new ShapeGeometry(arch, 40);
    const [at, uv] = [this.front.attributes['position'], this.front.attributes['uv']];
    for (let i = 0; i < at.count; i++) {
      uv.setXY(i, (at.getX(i) / HIGH) * 0.98 + 0.5, (at.getY(i) / HIGH) * 0.98 + 0.01);
    }
    this.front.scale(0.9, 0.945, 1).translate(0, HIGH * 0.027, 0.0415);
  }

  gold(hidden: boolean): MeshStandardMaterial {
    return this.material(
      `gold ${hidden}`,
      hidden,
      () =>
        new MeshStandardMaterial({
          color: '#f0bd4e',
          metalness: 1,
          roughness: 0.24,
          envMapIntensity: 1.9,
        }),
    );
  }

  paint(color: string, hidden: boolean): MeshStandardMaterial {
    return this.material(
      `paint ${color} ${hidden}`,
      hidden,
      () =>
        new MeshPhysicalMaterial({
          color,
          roughness: 0.25,
          clearcoat: 1,
          clearcoatRoughness: 0.12,
          envMapIntensity: 0.7,
        }),
    );
  }

  /** The ones of the fallen have lost their colours. */
  picture(face: Texture, hidden: boolean, fallen: boolean): MeshStandardMaterial {
    return this.material(
      `picture ${face.uuid} ${hidden} ${fallen}`,
      hidden,
      () =>
        new MeshPhysicalMaterial({
          map: face,
          roughness: 0.7,
          clearcoat: 0.3,
          clearcoatRoughness: 0.25,
          envMapIntensity: 0.4,
        }),
      fallen ? grey : undefined,
    );
  }

  dispose(): void {
    const { base, enamel, plate, front, shade } = this;
    for (const each of [base, enamel, plate, front, shade]) {
      each.dispose();
    }
    this.materials.forEach((material) => material.dispose());
  }

  /** Two tokens that look the same share it. */
  private material(
    name: string,
    hidden: boolean,
    make: () => MeshStandardMaterial,
    more?: Parameters<Mood['light']>[1],
  ): MeshStandardMaterial {
    let material = this.materials.get(name);
    if (!material) {
      material = this.mood.light(make(), more);
      material.transparent = hidden;
      material.opacity = hidden ? 0.45 : 1;
      this.materials.set(name, material);
    }
    return material;
  }
}

/** How a token looks on the table: a plate standing on a base. It was lying on the page, and it stands up. */
export class Figure {
  readonly group = new Group();
  private readonly base: Mesh;
  private readonly plate = new Group();
  private readonly gold: Mesh;
  private readonly front: Mesh;
  private readonly enamel: Mesh;
  private readonly cross;
  readonly shade: Mesh<BufferGeometry, ShaderMaterial>;
  private dark = 1;
  private hidden = false;

  constructor(private readonly workshop: Workshop) {
    const { base, enamel, plate, front, shade } = workshop;
    const gold = workshop.gold(false);
    this.enamel = new Mesh(enamel, gold);
    this.base = new Mesh(base, gold);
    this.gold = new Mesh(plate, gold);
    this.front = new Mesh(front, gold);
    this.plate.position.y = BASE;
    this.cross = cross(workshop.mood);
    this.cross.scale.set(WIDE * 0.5, HIGH * 0.46, 1);
    this.cross.position.set(0, HIGH / 2, 0.06);
    this.cross.renderOrder = 2;
    this.plate.add(this.gold, this.front, this.cross);
    this.group.add(this.base, this.enamel, this.plate);
    this.shade = new Mesh(shade, shadeMaterial());
    this.shade.renderOrder = 1;
  }

  /** The meshes that a finger can touch. */
  get solid(): Mesh[] {
    return [this.base, this.gold];
  }

  /** The other parts are inside the shadow of these ones, and what is hidden has none. */
  set shadows(shadows: boolean) {
    this.base.castShadow = this.gold.castShadow = shadows && !this.hidden;
  }

  dress(face: Texture, owner: string, hidden: boolean, fallen: boolean): void {
    const { workshop } = this;
    const gold = workshop.gold(hidden);
    this.hidden = hidden;
    for (const mesh of this.solid) {
      mesh.material = gold;
    }
    this.enamel.material = workshop.paint(owner, hidden);
    this.front.material = workshop.picture(face, hidden, fallen);
    this.group.traverse((each) => (each.receiveShadow = true));
    this.dark = hidden ? 0.4 : 1;
  }

  /**
   * From 0, lying on the page, to 1, standing on the table. The fallen are lying too, on their base, and as they fall
   * they are crossed out.
   */
  stand(amount: number, height: number, fallen: number): void {
    this.group.visible = this.shade.visible = amount > 0.001;
    const risen = overshoot(amount);
    const down = fallen ** 2;
    this.plate.rotation.x = (-Math.PI / 2) * Math.max(1 - risen, down);
    this.plate.position.z = down * HIGH * 0.5;
    this.cross.visible = fallen > 0;
    this.cross.material.uniforms['drawn'].value = fallen;
    this.group.scale.setScalar(0.5 + 0.5 * amount);
    const { up, dark } = this.shade.material.uniforms;
    up.value = Math.min(1, height);
    dark.value = this.dark * amount;
  }

  dispose(): void {
    this.shade.material.dispose();
    this.cross.geometry.dispose();
    this.cross.material.dispose();
  }
}

const grey: Parameters<Mood['light']>[1] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    '#include <map_fragment>\ndiffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 0.6;',
  );
};

/** The dark that a thing has right under it. It gets softer when the thing goes up. */
const shadeMaterial = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { up: { value: 0 }, dark: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 at;
      void main() {
        at = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 at;
      uniform float up, dark;
      void main() {
        float amount = smoothstep(0.98, 0.66 - up * 0.3, length(at)) * (0.62 - up * 0.3);
        gl_FragColor = vec4(0.05, 0.025, 0.01, amount * dark);
      }`,
  });
