import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { type Mood, NOISE } from './mood';
import { FOG, type Veil } from './veil';

/** One over the other, they look like something that has a body. */
const SHEETS = 7;
/** How high the last one is, in squares. */
const HIGH = 0.85;

/** The fog when the map is on the table, where one looks at it from a side and what is in it can stand out. */
export class Haze {
  readonly group = new Group();
  private readonly material: ShaderMaterial;
  private readonly plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly amount = { value: 0 };

  constructor(
    private readonly veil: Veil,
    mood: Mood,
  ) {
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      uniforms: { ...mood.uniforms, ...veil.uniforms, amount: this.amount },
      vertexShader: /* glsl */ `
varying vec2 vSquare;
varying float vHigh;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vSquare = uv * vec2(1.0, -1.0) + vec2(0.0, 1.0);
  vHigh = world.y / ${HIGH.toFixed(2)};
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
      fragmentShader: /* glsl */ `
uniform float night, clock, amount;
varying vec2 vSquare;
varying float vHigh;
${NOISE}
${FOG}
void main() {
  vec2 square = vSquare * cells;
  vec2 seen = veilAt(square, 0.42);
  vec3 wind = mistAt(square + vHigh * vec2(0.16, 0.1));
  float cover = 1.0 - smoothstep(0.1, 0.72, seen.g + (wind.y - 0.5) * 0.5);
  // The higher it is, the more holes it has.
  float thick = smoothstep(vHigh * 0.62 + 0.12, vHigh * 0.62 + 0.42, wind.y * 0.7 + wind.z * 0.42);
  vec2 rim = min(vSquare, 1.0 - vSquare) * cells;
  float alpha = cover * thick * smoothstep(0.0, 0.8, min(rim.x, rim.y)) * amount * (1.0 - 0.6 * through) * 0.55;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(fogColor(wind) * (0.82 + 0.3 * vHigh), alpha);
  #include <colorspace_fragment>
}`,
    });
    for (let i = 1; i <= SHEETS; i++) {
      const sheet = new Mesh(this.plane, this.material);
      sheet.position.y = (HIGH * i) / SHEETS;
      sheet.renderOrder = 10 + i;
      this.group.add(sheet);
    }
  }

  /** As big as the map, and only as much as it is on the table. While the map is rolled up there is none. */
  advance(half: Vector4, standing: number): void {
    this.amount.value = standing;
    this.group.visible = this.veil.isThere && standing > 0.02;
    this.group.scale.set(2 * half.x, 1, 2 * half.y);
  }

  dispose(): void {
    this.plane.dispose();
    this.material.dispose();
  }
}
