import { AdditiveBlending, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { Light } from '../../../core/api/models';
import { clamp } from '../../../shared/scene/motion';
import { type Mood } from '../../../shared/scene/mood';
import { type Piece } from './piece';

/** How far the glow of each one is seen, in squares. It is only to know who carries it: the server says what they see. */
const GLOW: Record<Light, number> = { CANDLE: 1.3, TORCH: 2.4, LAMP: 2.2, LANTERN: 2.8 };
const LIGHTING = 0.5;

interface Torch {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  light?: Light;
  size: number;
  lit: number;
}

/** The light around whoever carries one. */
export class Torches {
  readonly group = new Group();
  private readonly plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private readonly torches = new Map<string, Torch>();

  constructor(private readonly mood: Mood) {}

  set(lights: ReadonlyMap<string, Light | undefined>): void {
    for (const [id, light] of lights) {
      const torch = this.torches.get(id);
      if (torch) {
        torch.light = light;
        torch.size = light ? GLOW[light] : torch.size;
      } else if (light) {
        const mesh = new Mesh(this.plane, this.flame(this.torches.size));
        // Over the fog and the drawings, and under the tokens.
        mesh.renderOrder = 8;
        this.group.add(mesh);
        this.torches.set(id, { mesh, light, size: GLOW[light], lit: 0 });
      }
    }
  }

  advance(pieces: ReadonlyMap<string, Piece>, seconds: number, still: boolean): boolean {
    let changing = false;
    for (const [id, torch] of this.torches) {
      const piece = pieces.get(id);
      const wanted = torch.light && piece && !piece.leaving ? 1 : 0;
      const step = still ? 1 : seconds / LIGHTING;
      torch.lit = clamp(wanted, torch.lit - step, torch.lit + step);
      changing ||= torch.lit !== wanted;
      if (!torch.lit && !wanted) {
        this.group.remove(torch.mesh);
        torch.mesh.material.dispose();
        this.torches.delete(id);
        continue;
      }
      if (piece) {
        const { x, z } = piece.position;
        torch.mesh.position.set(x, 0.012, z);
      }
      torch.mesh.scale.setScalar(torch.size);
      torch.mesh.material.uniforms['lit'].value = torch.lit;
    }
    return changing;
  }

  dispose(): void {
    this.torches.forEach(({ mesh }) => mesh.material.dispose());
    this.plane.dispose();
  }

  /** Each one trembles at its own pace. */
  private flame(seed: number): ShaderMaterial {
    const { night, clock } = this.mood.uniforms;
    return new ShaderMaterial({
      ...{ transparent: true, depthWrite: false, blending: AdditiveBlending },
      uniforms: { night, clock, lit: { value: 0 }, seed: { value: seed * 2.7 } },
      vertexShader: /* glsl */ `
varying vec2 at;
void main() {
  at = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
varying vec2 at;
uniform float night, clock, lit, seed;
void main() {
  float tremble = 1.0 + 0.05 * sin(clock * 11.0 + seed) * sin(clock * 6.1 + seed * 2.0) + 0.03 * sin(clock * 23.0 + seed);
  float far = length(at) / tremble;
  float glow = pow(clamp(1.0 - far, 0.0, 1.0), 1.7);
  gl_FragColor = vec4(vec3(1.0, 0.52, 0.14) * glow * lit * mix(0.34, 0.62, night), 1.0);
  #include <colorspace_fragment>
}`,
    });
  }
}
