import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import { CROSS } from './cross';
import { type Mood } from '../../../shared/scene/mood';

/** The medal takes up a little less than its square, and there is room around it for its shadow and its rings. */
const REACH = 1.16;

const plane = new PlaneGeometry(REACH, REACH).rotateX(-Math.PI / 2);

/**
 * How a token looks on the page: painted, with its line of ink and a golden edge. On the table there is a figure
 * instead, but what goes around it is the same: who has it, whether it is chosen and where it looks.
 */
export class Medal {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly uniforms;

  constructor({ uniforms: { night, clock } }: Mood) {
    this.uniforms = {
      face: { value: null as Texture | null },
      owner: { value: new Color() },
      /** Who has it in the hand, or a ring for the one that is chosen. */
      holder: { value: new Color() },
      held: { value: 0 },
      chosen: { value: 0 },
      hidden: { value: 0 },
      turn: { value: 0 },
      up: { value: 0 },
      seen: { value: 1 },
      /** How much of the cross of the fallen is drawn, and how red it is because of a blow. */
      fallen: { value: 0 },
      hurt: { value: 0 },
      night,
      clock,
    };
    this.mesh = new Mesh(
      plane,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          varying vec2 at;
          void main() {
            at = position.xz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  set face(face: Texture) {
    this.uniforms.face.value = face;
  }

  dress(owner: string, hidden: boolean): void {
    this.uniforms.owner.value.set(owner);
    this.uniforms.hidden.value = hidden ? 1 : 0;
  }

  suffer(fallen: number, hurt: number): void {
    this.uniforms.fallen.value = fallen;
    this.uniforms.hurt.value = hurt;
  }

  /** How it is at this moment: how high, where it looks, how visible, and whether somebody has it. */
  pose(up: number, turn: number, seen: number, chosen: boolean, holder?: string): void {
    const { uniforms, mesh } = this;
    uniforms.up.value = up;
    uniforms.turn.value = turn;
    uniforms.seen.value = seen;
    uniforms.chosen.value = chosen ? 1 : 0;
    uniforms.held.value = holder ? 1 : 0;
    if (holder) {
      uniforms.holder.value.set(holder);
    }
    mesh.visible = seen > 0.001 || chosen || !!holder || turn % (2 * Math.PI) !== 0;
    // On the page the order decides who is on top. On the table there are things in front of others.
    mesh.material.depthTest = seen < 0.5;
  }

  dispose(): void {
    this.mesh.material.dispose();
  }
}

const FRAGMENT = /* glsl */ `
${CROSS}
varying vec2 at;
uniform sampler2D face;
uniform vec3 owner, holder;
uniform float held, chosen, hidden, turn, up, seen, night, clock, fallen, hurt;

vec4 over(vec4 below, vec3 color, float amount) {
  return vec4(mix(below.rgb, color, amount), mix(below.a, 1.0, amount));
}
float band(float far, float radius, float half_, float soft) {
  return smoothstep(soft, -soft, abs(far - radius) - half_);
}
void main() {
  const vec3 INK = vec3(0.0045, 0.003, 0.002);
  float far = length(at), soft = fwidth(far) * 0.75;

  // The shadow falls to the lower right, and goes away from the token when somebody lifts it.
  float shade = length(at - vec2(0.022, 0.03) * (1.0 + up * 3.4));
  vec4 color = vec4(0.012, 0.006, 0.003, 0.5 * smoothstep(0.5 + up * 0.04, 0.42 - up * 0.07, shade));

  float around = atan(at.y, at.x);
  vec3 gold = mix(vec3(1.0, 0.74, 0.27), vec3(0.36, 0.14, 0.015), smoothstep(-0.7, 1.0, sin(around * 2.0 + 2.2) * 0.75 + sin(around + 5.6) * 0.45));
  color = over(color, gold, smoothstep(soft, -soft, far - 0.462));
  color = over(color, INK, band(far, 0.456, 0.008, soft));
  color = over(color, owner, band(far, 0.4, 0.016, soft));
  color = over(color, INK, band(far, 0.42, 0.004, soft));

  float s = sin(turn), c = cos(turn);
  vec2 inside = vec2(c * at.x + s * at.y, c * at.y - s * at.x);
  vec3 picture = texture2D(face, vec2(inside.x, -inside.y) / 0.768 + 0.5).rgb;
  picture = mix(picture, vec3(dot(picture, vec3(0.3, 0.59, 0.11))) * 0.55, min(1.0, fallen * 3.0));
  picture = mix(picture, vec3(0.62, 0.02, 0.01), hurt * 0.75);
  color = over(color, picture, smoothstep(soft, -soft, far - 0.38));
  color = over(color, INK, band(far, 0.381, 0.006, soft));
  color = over(color, vec3(0.42, 0.012, 0.006), 0.94 * crossAt(at / 0.46, fallen));
  color.a *= mix(1.0, 0.5, hidden) * seen;

  // A golden point says where it looks, once somebody has turned it.
  float up_ = -inside.y;
  float point = max(abs(inside.x) - (0.578 - up_) * 0.95, 0.43 - up_);
  float turned = step(0.01, abs(turn));
  color = over(color, INK, smoothstep(soft, -soft, point) * turned);
  color = over(color, gold, smoothstep(soft, -soft, point + 0.018) * turned);

  float dashes = smoothstep(0.24, 0.2, abs(fract(around * 2.2281692 + clock * 0.12) - 0.5) * 0.7);
  color = over(color, vec3(0.42, 0.012, 0.008), band(far, 0.52, 0.021, soft) * dashes * chosen);
  color = over(color, holder, band(far, 0.52, 0.021, soft) * held);

  gl_FragColor = vec4(color.rgb * mix(1.0, 0.86, night), color.a);
  #include <colorspace_fragment>
}`;
