import {
  type BufferGeometry,
  DoubleSide,
  type IUniform,
  Mesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  RGBADepthPacking,
  type Texture,
  Vector2,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { GridView } from '../../core/api/models';
import { Measures } from './eye';
import { type Mood } from './mood';
import { ease, Span } from './motion';
import { COVER_IT, FOG, type Veil } from './veil';

/** How much parchment there is around the map, in squares. */
const EDGE = 0.85;
const KINDS: Record<GridView['kind'], number> = { SQUARE: 1, HEX_ROWS: 2, HEX_COLUMNS: 3 };

/** How long a map takes to go and the next one to come, in seconds. */
const GOES = 0.6;
const COMES = 1.1;

/** On the table the parchment is rolled up from both sides, and the next one opens from the middle. */
const ROLL = /* glsl */ `
uniform float open, edge;
uniform vec2 size;
varying vec2 vSquare;
void roll(inout vec3 p, inout vec3 n) {
  vec2 middle = size * 0.5 + ${EDGE};
  float front = open * (middle.x + 0.02), past = abs(p.x) - front, side = sign(p.x);
  if (open < 0.999 && past > 0.0) {
    float radius = 0.42 + 0.036 * min(past, 3.0), angle = past / radius;
    p.x = side * (front + radius * sin(angle));
    p.y += radius * (1.0 - cos(angle)) + angle * 0.004;
    n = vec3(-side * sin(angle), cos(angle), 0.0);
  }
  // The corners never want to lie flat.
  vec2 corner = abs(p.xz) - middle + 2.2;
  float curl = max(corner.x + corner.y - 2.6, 0.0);
  p.y += curl * curl * 0.22 * step(0.999, open) * edge;
}`;

/** On the page the map is painted, and the grid goes over it. */
const PAINT = /* glsl */ `
vec2 beyond = max(-vSquare, vSquare - size);
float away = max(beyond.x, beyond.y);
float ragged = (${EDGE} - 0.1 - 0.16 * noiseAt(vSquare * 1.7) - 0.07 * noiseAt(vSquare * 7.0)) * edge;
if (away > ragged) discard;
vec3 skin = texture2D(paper, vSquare * 0.09).rgb;
skin *= 1.0 - 0.5 * smoothstep(ragged - 0.3, ragged, away) * edge;
vec2 pixel = fwidth(vSquare);
vec2 seat = vec2(vSquare.x / size.x, 1.0 - vSquare.y / size.y);
vec3 picture = texture2D(image, seat).rgb;

// The line is dark on what is light, and light on what is dark.
float near = 1.0;
vec2 cell = vSquare - start;
if (kind < 1.5) {
  vec2 line = abs(fract(cell - 0.5) - 0.5) / pixel;
  near = min(line.x, line.y);
} else {
  if (kind > 2.5) cell = cell.yx;
  near = toHexagon(cell) / max(pixel.x, pixel.y);
}
// It looks at the whole square, because on each point it would be full of dashes.
float light = dot(textureLod(image, seat, blur).rgb, vec3(0.3, 0.59, 0.11));
vec3 line = mix(vec3(0.5), vec3(0.014), smoothstep(0.006, 0.018, light));
picture = mix(picture, line, (1.0 - smoothstep(0.35, 1.35, near)) * grid * step(0.5, kind));

${COVER_IT}
// It gets painted from the middle, with the wet edge darker.
float order = cloudsAt(vSquare * 0.33) * 0.75 + length((vSquare / size - 0.5) * vec2(1.0, 0.8)) * 0.75;
float wet = shown * 1.35 - order;
picture = mix(picture * 0.45, picture, smoothstep(0.0, 0.12, wet));
picture = mix(skin, picture, smoothstep(0.0, 0.035, wet));

float soft = length(pixel) * 0.7;
picture = mix(picture, vec3(0.014, 0.009, 0.006), smoothstep(-2.2 * soft, -1.2 * soft, away) * (1.0 - edge));
diffuseColor.rgb = mix(skin, picture, max(smoothstep(soft, -soft, away), 1.0 - edge));
float gold = smoothstep(soft, 0.0, abs(away - 0.05) - 0.035) * edge;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.3, 0.05), gold * 0.9);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.015), smoothstep(soft, 0.0, abs(away - 0.13) - 0.008) * edge);
if (!gl_FrontFacing) diffuseColor.rgb = skin * 0.8;
`;

const HEXAGON = /* glsl */ `
// The distance to the nearest side. A hexagon with a corner up is one unit wide and has its centre at the origin.
float toHexagon(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(p + s * 0.5, s) - s * 0.5;
  vec2 b = mod(p, s) - s * 0.5;
  vec2 q = abs(dot(a, a) < dot(b, b) ? a : b);
  return 0.5 - max(dot(q, s * 0.5), q.x);
}`;

/** What comes instead of the map that was there. */
interface Change {
  image?: Texture;
  /** The old one has just gone, and this one has to be laid. */
  done: () => void;
}

/** The map, on its parchment. */
export class Sheet {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly uniforms = {
    image: { value: null as Texture | null },
    paper: { value: null as Texture | null },
    size: { value: new Vector2(1, 1) },
    start: { value: new Vector2() },
    kind: { value: 0 },
    grid: { value: 0.36 },
    /** How small the picture has to be made for a square to be one point. */
    blur: { value: 0 },
    /** How much of the map is painted, and how much of the parchment is unrolled. */
    shown: { value: 0 },
    open: { value: 1 },
    /** The parchment around the map is only there on the table. */
    edge: { value: 0 },
  } satisfies Record<string, IUniform>;
  private going?: { span: Span; change: Change };
  private coming?: Span;
  /** Without a map there is nothing to take away before the next one. */
  private empty = true;

  constructor(
    private readonly mood: Mood,
    paper: Texture,
    /** How many squares wide and high the map is. The fog also needs it. */
    size: Vector2,
    private readonly veil: Veil,
  ) {
    this.uniforms.size.value = size;
    paper.wrapS = paper.wrapT = RepeatWrapping;
    this.uniforms.paper.value = paper;
    const material = mood.light(
      new MeshStandardMaterial({ roughness: 0.92, side: DoubleSide, envMapIntensity: 0.35 }),
      (shader) => {
        this.move(shader, true);
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform sampler2D image, paper;
            uniform vec2 size, start;
            uniform float kind, grid, shown, edge, blur;
            varying vec2 vSquare;
            ${HEXAGON}`,
          )
          // The light of the room comes before this, and the fog needs it.
          .replace('void main() {', `${FOG}\nvoid main() {`)
          .replace('#include <map_fragment>', PAINT);
      },
    );
    this.mesh = new Mesh(new PlaneGeometry(1, 1, 220, 24).rotateX(-Math.PI / 2), material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    const shade = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    shade.onBeforeCompile = (shader) => this.move(shader, false);
    this.mesh.customDepthMaterial = shade;
  }

  /** The pieces wait in the air while there is no map under them. */
  get changing(): boolean {
    return !!this.going;
  }

  /** From 0, on the page, to 1, on the table. */
  set edge(value: number) {
    this.uniforms.edge.value = value;
  }

  /** Where the map is, for whoever wants its corners: half of its size and its edge. */
  get half(): Vector4 {
    const { x, y } = this.uniforms.size.value;
    return new Vector4(x / 2, y / 2, EDGE, 0);
  }

  /** How long it takes to get to a place that is so far from the middle, in seconds. */
  reaches(x: number): number {
    return this.coming ? COMES * (0.2 + (0.8 * Math.abs(x)) / this.half.x) : 0;
  }

  change(change: Change, atOnce: boolean): void {
    if (atOnce) {
      this.going = this.coming = undefined;
      this.put(change);
      this.uniforms.shown.value = this.uniforms.open.value = 1;
      change.done();
    } else {
      this.coming = undefined;
      this.going = { span: new Span(this.empty ? 0 : GOES), change };
    }
  }

  /** How big it is, and where its squares are if it has them. */
  lay({ width, height, square }: Measures, grid?: GridView): void {
    this.uniforms.kind.value = grid?.visible ? KINDS[grid.kind] : 0;
    this.uniforms.start.value.set((grid?.x ?? 0) / square, (grid?.y ?? 0) / square);
    this.uniforms.size.value.set(width / square, height / square);
    const { image, blur } = this.uniforms;
    const pixels = (image.value?.userData['width'] as number | undefined) ?? width;
    blur.value = Math.max(0, Math.log2((square * pixels) / width));
  }

  advance(seconds: number, onTable: boolean): boolean {
    const { shown, open } = this.uniforms;
    const set = (amount: number) => {
      shown.value = onTable ? 1 : amount;
      open.value = onTable ? 0.015 + 0.985 * amount : 1;
      const { painted, reach } = this.mood.uniforms;
      painted.value = shown.value;
      reach.value = open.value < 1 ? open.value * (this.half.x + EDGE) : 1e6;
    };
    if (this.going) {
      const { span, change } = this.going;
      const passed = Math.min(1, span.pass(seconds));
      set(1 - ease(passed));
      if (passed === 1) {
        this.going = undefined;
        this.put(change);
        this.coming = new Span(COMES);
        set(0);
        change.done();
      }
    } else if (this.coming) {
      const passed = Math.min(1, this.coming.pass(seconds));
      set(ease(passed));
      if (passed === 1) {
        this.coming = undefined;
      }
    }
    return !!this.going || !!this.coming;
  }

  dispose(): void {
    this.uniforms.image.value?.dispose();
    this.uniforms.paper.value?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
  }

  private put({ image }: Change): void {
    if (this.uniforms.image.value !== image) {
      this.uniforms.image.value?.dispose();
    }
    this.uniforms.image.value = image ?? null;
    this.empty = !image;
    this.mesh.visible = !!image;
  }

  /** The shadow only needs to know where each point is, and not where it looks. */
  private move(shader: WebGLProgramParametersWithUniforms, lit: boolean): void {
    Object.assign(shader.uniforms, this.uniforms, this.veil.uniforms);
    const place = /* glsl */ `
      vec3 rolled = position * vec3(size.x + ${2 * EDGE}, 1.0, size.y + ${2 * EDGE});
      vSquare = rolled.xz + size * 0.5;
      vec3 rolledNormal = vec3(0.0, 1.0, 0.0);
      roll(rolled, rolledNormal);`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${ROLL}`)
      .replace(
        '#include <begin_vertex>',
        `${lit ? '' : place}
        vec3 transformed = rolled;`,
      );
    if (lit) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `${place}
        vec3 objectNormal = rolledNormal;`,
      );
    }
  }
}
