import {
  CanvasTexture,
  DoubleSide,
  type IUniform,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RGBADepthPacking,
  SRGBColorSpace,
} from 'three';
import { type Mood } from '../../../shared/scene/mood';
import { mix, overshoot } from '../../../shared/scene/motion';

const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 100" width="300" height="500"><g stroke="#2b1c12" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M12 98V5" stroke-width="5.500"/><path d="M14 9Q32 1 54 11L46 26L54 43Q32 34 14 45Z" fill="#a01f18"/><path d="M33 13l3 8h8l-6.500 5 2.500 8-7-5-7 5 2.500-8-6.500-5h8z" fill="#e8bb4c" stroke-width="2"/></g></svg>`;

const FLAT = 0.52;
const TALL = 0.95;
const HIGH = 100 / 60;
const APPEARS = 0.6;

/** The banner of the group. It never stops moving in the wind. */
export class Standard {
  readonly mesh: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly uniforms = { wind: { value: 0 }, stand: { value: 0 } } satisfies Record<
    string,
    IUniform
  >;
  private readonly picture: CanvasTexture;
  private place?: { x: number; z: number };
  private age = 0;
  /** How high it jumps while they walk. */
  hop = 0;
  /** Next to the drawing of a place, and not over it. */
  aside = false;

  constructor(mood: Mood) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 500 });
    this.picture = new CanvasTexture(canvas);
    this.picture.colorSpace = SRGBColorSpace;
    this.picture.anisotropy = 8;
    const image = new Image();
    image.onload = () => {
      canvas.getContext('2d')?.drawImage(image, 0, 0);
      this.picture.needsUpdate = true;
    };
    image.src = `data:image/svg+xml,${encodeURIComponent(DRAWING)}`;
    const wave = (vertex: string) =>
      vertex.replace('#include <common>', '#include <common>\nuniform float wind, stand;').replace(
        '#include <begin_vertex>',
        /* glsl */ `vec3 transformed = vec3(position);
float cloth = smoothstep(0.24, 0.95, uv.x) * step(0.45, uv.y);
float gust = sin(uv.x * 7.0 - wind * 5.2 + uv.y * 1.6) * cloth;
transformed.z += gust * 0.09;
transformed.y += gust * mix(0.024, 0.008, stand);`,
      );
    const material = mood.light(
      new MeshStandardMaterial({
        ...{ map: this.picture, alphaTest: 0.35, side: DoubleSide },
        ...{ roughness: 0.9, envMapIntensity: 0.3 },
      }),
      (shader) => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = wave(shader.vertexShader);
      },
    );
    this.mesh = new Mesh(new PlaneGeometry(1, HIGH, 14, 8).translate(0.32, HIGH / 2, 0), material);
    const shade = new MeshDepthMaterial({
      ...{ depthPacking: RGBADepthPacking, map: this.picture, alphaTest: 0.35 },
      side: DoubleSide,
    });
    shade.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = wave(shader.vertexShader);
    };
    this.mesh.customDepthMaterial = shade;
    this.mesh.castShadow = true;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  put(place: { x: number; z: number } | undefined, atOnce: boolean): void {
    if (!this.place || atOnce) {
      this.age = atOnce ? APPEARS : 0;
    }
    this.place = place;
    this.mesh.visible = !!place;
  }

  get at(): { x: number; z: number } | undefined {
    return this.place;
  }

  /** Where its foot is, and how big it is. */
  get box(): { x: number; z: number; width: number; height: number } | undefined {
    const { position, scale, visible } = this.mesh;
    return visible
      ? { x: position.x, z: position.z, width: scale.x, height: scale.y * HIGH }
      : undefined;
  }

  advance(seconds: number, standing: number, grown: number, still: boolean): boolean {
    const { mesh, place } = this;
    if (!place) {
      return false;
    }
    this.age = still ? APPEARS : Math.min(APPEARS, this.age + seconds);
    this.uniforms.wind.value += still ? 0 : seconds;
    this.uniforms.stand.value = standing;
    const big = mix(FLAT, TALL, standing) * grown * overshoot(this.age / APPEARS);
    mesh.scale.setScalar(big);
    mesh.rotation.x = (standing - 1) * (Math.PI / 2);
    mesh.position.set(
      place.x + (this.aside ? mix(0.42, 0.75, standing) * grown : 0),
      0.03 + this.hop * big * 0.4 * standing,
      place.z - this.hop * big * 0.3 * (1 - standing),
    );
    return this.age < APPEARS;
  }

  dispose(): void {
    this.picture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
  }
}
