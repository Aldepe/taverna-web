import {
  CanvasTexture,
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { type Mood } from '../../../shared/scene/mood';
import { mix, towards } from '../../../shared/scene/motion';
import { type Piece } from './piece';

/** The seal of a state: its colour, and its lines on a square of 24. */
export interface Wax {
  colour: string;
  drawing: string;
}

/** How a token is, for whoever can know it. Without a part, nothing is said about its health. */
export interface Vital {
  /** From 0 to 1. */
  part?: number;
  colour: string;
  seals: readonly Wax[];
}

/** The seals that fit next to a token. */
const MOST_SEALS = 4;
/** What each one says to the graphics card. */
const NUMBERS = 4;
const CELLS = 4;
const CELL = 96;
/** What has been lost stays a moment, and then it goes. In seconds. */
const WAIT = 0.45;

interface Bar {
  now: number;
  ghost: number;
  wait: number;
}

/**
 * The bars and the seals of all the tokens. They always look to whoever is looking and hardly change their size, so
 * that they can be read from far. All of them are one single thing to draw, because there can be hundreds.
 */
export class Vitals {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private known: ReadonlyMap<string, Vital> = new Map();
  private readonly bars = new Map<string, Bar>();
  private readonly atlas = new Atlas();
  private readonly colour = new Color();
  private room = 0;

  constructor({ uniforms: { night } }: Mood) {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        night,
        atlas: { value: this.atlas.texture },
        pixel: { value: 0.01 },
        standing: { value: 0 },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new Mesh(this.geometry(64), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }

  set(known: ReadonlyMap<string, Vital>): void {
    this.known = known;
    for (const id of this.bars.keys()) {
      if (known.get(id)?.part === undefined) {
        this.bars.delete(id);
      }
    }
  }

  /** The pixel is how much a pixel of the screen is, one step away. Says whether some bar is still going down. */
  advance(
    pieces: ReadonlyMap<string, Piece>,
    seconds: number,
    standing: number,
    pixel: number,
  ): boolean {
    const { mesh } = this;
    if (pieces.size * (MOST_SEALS + 1) > this.room) {
      mesh.geometry.dispose();
      mesh.geometry = this.geometry(pieces.size * (MOST_SEALS + 1) * 2);
    }
    const { place, paint, more } = mesh.geometry.attributes as Record<
      'place' | 'paint' | 'more',
      InstancedBufferAttribute
    >;
    let [count, moving] = [0, false];
    const put = (
      [x, y, z, size]: [number, number, number, number],
      colour: string,
      about: [number, number, number, number],
    ) => {
      place.setXYZW(count, x, y, z, size);
      this.colour.set(colour).toArray(paint.array, count * 3);
      more.setXYZW(count, ...about);
      count++;
    };
    for (const [id, vital] of this.known) {
      const piece = pieces.get(id);
      if (!piece || piece.leaving || piece.fallen) {
        continue;
      }
      const { size, position } = piece;
      const { x, z, height } = position;
      const seen = piece.grownUp;
      if (vital.part !== undefined) {
        const bar = this.drain(id, vital.part, seconds);
        moving ||= Math.abs(bar.now - vital.part) + Math.abs(bar.ghost - vital.part) > 0.002;
        // On the table, a little in front of the base, like the sign of a shop.
        const foot = z + size * mix(0.5, 0.56, standing);
        put([x, 0.02 + height * standing, foot, size * seen], vital.colour, [
          0,
          0,
          bar.now,
          bar.ghost,
        ]);
      }
      vital.seals.slice(0, MOST_SEALS).forEach((wax, i) => {
        // On the page they go around the medal. On the table, next to the head of the figure.
        const up = (height + size * 0.95) * standing;
        const back = z + size * mix(-0.36, 0.12, standing);
        put([x + size * 0.38, up, back, size * seen], wax.colour, [
          1,
          i,
          this.atlas.cell(wax.drawing),
          0,
        ]);
      });
    }
    mesh.geometry.instanceCount = count;
    mesh.visible = count > 0;
    for (const each of [place, paint, more]) {
      each.needsUpdate = true;
    }
    Object.assign(mesh.material.uniforms['pixel'], { value: pixel });
    Object.assign(mesh.material.uniforms['standing'], { value: standing });
    // On the page they go over everything. On the table there are figures in front of others.
    mesh.material.depthTest = standing > 0.5;
    return moving;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.atlas.texture.dispose();
  }

  private drain(id: string, part: number, seconds: number): Bar {
    let bar = this.bars.get(id);
    if (!bar) {
      this.bars.set(id, (bar = { now: part, ghost: part, wait: 0 }));
    }
    if (part < bar.now - 0.002 && bar.ghost - bar.now < 0.002) {
      bar.wait = WAIT;
    }
    bar.now += (part - bar.now) * towards(16, seconds);
    bar.wait -= seconds;
    if (bar.wait <= 0 || part > bar.ghost) {
      bar.ghost += (part - bar.ghost) * towards(7, seconds);
    }
    return bar;
  }

  private geometry(room: number): InstancedBufferGeometry {
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.attributes['position']);
    geometry.setAttribute(
      'place',
      new InstancedBufferAttribute(new Float32Array(room * NUMBERS), 4),
    );
    geometry.setAttribute('paint', new InstancedBufferAttribute(new Float32Array(room * 3), 3));
    geometry.setAttribute(
      'more',
      new InstancedBufferAttribute(new Float32Array(room * NUMBERS), 4),
    );
    this.room = room;
    return geometry;
  }
}

/** The drawings of the seals, on one picture. Each one is painted the first time that somebody has it. */
class Atlas {
  readonly texture: CanvasTexture;
  private readonly pen: CanvasRenderingContext2D;
  private readonly cells = new Map<string, number>();

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CELLS * CELL;
    this.pen = canvas.getContext('2d')!;
    this.texture = new CanvasTexture(canvas);
    this.texture.anisotropy = 4;
  }

  cell(drawing: string): number {
    const before = this.cells.get(drawing);
    if (before !== undefined) {
      return before;
    }
    const cell = this.cells.size % CELLS ** 2;
    const { pen } = this;
    this.cells.set(drawing, cell);
    pen.save();
    pen.translate((cell % CELLS) * CELL, Math.floor(cell / CELLS) * CELL);
    pen.scale(CELL / 24, CELL / 24);
    Object.assign(pen, {
      strokeStyle: '#fff',
      lineWidth: 2.3,
      lineCap: 'round',
      lineJoin: 'round',
    });
    pen.stroke(new Path2D(drawing));
    pen.restore();
    this.texture.needsUpdate = true;
    return cell;
  }
}

/** The bar is 0.84 of its token and the seal 0.42, but neither gets too small to be seen nor too big. */
const VERTEX = /* glsl */ `
attribute vec4 place, more;
attribute vec3 paint;
uniform float pixel, standing;
varying vec2 at, box;
varying vec3 tint;
varying vec4 about;
void main() {
  vec4 view = viewMatrix * vec4(place.xyz, 1.0);
  float unit = -view.z * pixel;
  float size = place.w;
  if (more.x < 0.5) {
    box = vec2(0.86 * size, clamp(0.13 * size, 6.0 * unit, 14.0 * unit) * step(0.001, size));
    view.y += mix(-box.y * 0.5 - 2.0 * unit, box.y * 0.5, standing);
  } else {
    float wide = clamp(0.44 * size, 13.0 * unit, 27.0 * unit) * step(0.001, size);
    box = vec2(wide);
    view.y -= more.y * wide * 0.84;
  }
  at = position.xy;
  tint = paint;
  about = more;
  view.xy += position.xy * box;
  box /= unit;
  gl_Position = projectionMatrix * view;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 at, box;
varying vec3 tint;
varying vec4 about;
uniform sampler2D atlas;
uniform float night;
const vec3 INK = vec3(0.0137, 0.0103, 0.007);

void main() {
  vec4 color;
  if (about.x < 0.5) {
    // Everything is measured in pixels of the screen, so the lines are always as thin.
    vec2 edge = box * 0.5 - abs(at) * box;
    float inside = min(edge.x, edge.y);
    float along = at.x + 0.5;
    vec3 life = tint * mix(0.78, 1.25, smoothstep(-0.5, 0.5, at.y));
    vec3 bar = mix(INK * 2.0, vec3(1.0, 0.89, 0.58), step(along, about.w));
    bar = mix(bar, life, step(along, about.z));
    color = vec4(mix(vec3(0.78, 0.48, 0.07), bar, smoothstep(0.7, 1.7, inside)), 1.0);
    color.rgb = mix(INK, color.rgb, smoothstep(0.2, 0.9, inside));
    color.a = smoothstep(-0.2, 0.4, inside);
  } else {
    float around = atan(at.y, at.x);
    float far = length(at) + 0.012 * sin(around * 3.0 + 1.0) + 0.008 * sin(around * 5.0);
    float soft = fwidth(far);
    vec3 wax = mix(tint, vec3(1.0), 0.45 * smoothstep(0.26, 0.0, length(at - vec2(-0.14, 0.17))));
    vec2 cell = vec2(mod(about.z, 4.0), floor(about.z / 4.0));
    vec2 inside = clamp(at / 0.68 + 0.5, 0.0, 1.0);
    float line = texture2D(atlas, vec2((cell.x + inside.x) / 4.0, 1.0 - (cell.y + 1.0 - inside.y) / 4.0)).a;
    wax = mix(wax, vec3(1.0, 0.94, 0.76), line);
    color = vec4(mix(INK, wax, smoothstep(0.44 + soft, 0.44 - soft, far)), smoothstep(0.5, 0.5 - soft * 2.0, far));
  }
  gl_FragColor = vec4(color.rgb * mix(1.0, 0.88, night), color.a);
  #include <colorspace_fragment>
}`;
