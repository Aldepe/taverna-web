import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { type Mood } from '../../../shared/scene/mood';
import { clamp, overshoot } from '../../../shared/scene/motion';
import { type Piece } from './piece';

/** How long it takes to come out, in seconds. */
const RISING = 0.9;

/** The gilded sun that is under whoever is playing. */
export class Sun {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private over?: string;
  private wanted?: string;
  private risen = 0;

  constructor({ uniforms: { night, clock, plain } }: Mood) {
    this.mesh = new Mesh(
      new PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        ...{ transparent: true, depthWrite: false, vertexShader: VERTEX, fragmentShader: FRAGMENT },
        uniforms: { night, clock, plain, turn: { value: 0 } },
      }),
    );
    // Over the drawings and under the tokens.
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  shine(over?: string): void {
    this.wanted = over;
  }

  /** It sets under the one before and rises under the next one. */
  advance(pieces: ReadonlyMap<string, Piece>, seconds: number, still: boolean): boolean {
    const { mesh } = this;
    if (this.over !== this.wanted) {
      this.risen = still ? 0 : clamp(this.risen - seconds * 5, 0, 1);
      if (!this.risen) {
        this.over = this.wanted;
      }
    } else if (this.over) {
      this.risen = still ? 1 : Math.min(1, this.risen + seconds / RISING);
    }
    const piece = this.over === undefined ? undefined : pieces.get(this.over);
    mesh.visible = !!piece && !piece.leaving && this.risen > 0;
    if (piece) {
      const { x, z } = piece.position;
      mesh.position.set(x, 0.008, z);
      mesh.scale.setScalar(Math.max(0.0001, overshoot(this.risen)) * piece.size);
      mesh.material.uniforms['turn'].value = (1 - this.risen) ** 2 * 2.4;
    }
    return this.over !== this.wanted || (!!this.over && this.risen < 1);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const VERTEX = /* glsl */ `
varying vec2 at;
void main() {
  at = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** On the page it is still, so that the graphics card can rest. On the table everything moves a little. */
const FRAGMENT = /* glsl */ `
varying vec2 at;
uniform float night, clock, plain, turn;
void main() {
  float far = length(at), soft = fwidth(far);
  float around = atan(at.y, at.x) / 6.2831853 + turn + clock * 0.02 * (1.0 - plain);
  float ray = fract(around * 16.0);
  float up = 1.0 - abs(ray - 0.5) * 2.0;
  float tip = mix(0.8, 0.96, step(1.0, mod(floor(around * 16.0), 2.0)));
  float edge = mix(0.62, tip, up);
  float inside = max(far - edge, 0.5 - far);
  vec3 gold = mix(vec3(1.0, 0.8, 0.25), vec3(0.95, 0.5, 0.05), smoothstep(0.5, 0.95, far));
  float glow = smoothstep(1.0, 0.45, far) * 0.5;
  vec4 color = vec4(1.0, 0.65, 0.12, glow * step(0.48, far));
  float line = smoothstep(soft, -soft, inside - 0.018);
  color = mix(color, vec4(0.0137, 0.0103, 0.007, 1.0), line);
  color = mix(color, vec4(gold, 1.0), smoothstep(soft, -soft, inside + 0.012));
  gl_FragColor = vec4(color.rgb * mix(1.0, 0.85, night), color.a);
  #include <colorspace_fragment>
}`;
