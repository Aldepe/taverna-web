import {
  DataTexture,
  type IUniform,
  LinearFilter,
  RGFormat,
  type Texture,
  UnsignedByteType,
} from 'three';
import { Area, Mesh } from '../geometry/area';
import { clamp } from './motion';
import { MIST } from './textures';

/** What covers the map for whoever is looking at it. */
export interface Cover {
  /** What they have in front of them, and what they only remember. */
  clear: Area;
  dim: Area;
  /** The DM also sees what is under it. */
  through: boolean;
}

/** How long a cell takes to open and to close, in seconds, and how quick the hole grows, in cells for each second. */
const OPENS = 0.5;
const CLOSES = 0.4;
const SPREADS = 90;
const LONGEST_WAIT = 1.4;

/** How the fog looks. It is on the map itself, and also over it in several sheets when the map is on the table. */
export const FOG = /* glsl */ `
uniform sampler2D veil, mist;
uniform vec2 cells;
uniform float foggy, through, tight;
/** What is seen around a place, softly: how much is open now, and how much is known. */
vec2 veilAt(vec2 square, float around) {
  vec2 at = square / cells;
  vec2 seen = texture2D(veil, at).rg * 2.0;
  for (int i = 0; i < 10; i++) {
    float angle = float(i) * 0.6283;
    float far = around * (i % 2 == 0 ? 1.0 : 0.55);
    seen += texture2D(veil, at + far * vec2(cos(angle), sin(angle)) / cells).rg;
  }
  return seen / 12.0;
}
/** Three layers that move each on its own way and push each other. They are turned, so that nobody sees them repeat. */
vec3 mistAt(vec2 square) {
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8), more = mat2(0.28, 0.96, -0.96, 0.28);
  vec2 at = square / ${MIST}.0;
  float slow = texture2D(mist, at * 0.5 + clock * vec2(0.0028, 0.0011)).r;
  float quick = texture2D(mist, turn * at * 1.05 - clock * vec2(0.0031, -0.0016) + slow * 0.106).g;
  float wisp = texture2D(mist, more * at * 2.6 + clock * vec2(-0.0038, 0.0031) + quick * 0.0625).b;
  return vec3(slow, quick, wisp);
}
vec3 fogColor(vec3 mist) {
  vec3 color = mix(vec3(0.19, 0.24, 0.3), vec3(0.79, 0.81, 0.84), smoothstep(0.25, 0.72, mist.y * 0.75 + mist.z * 0.3));
  return mix(color, color * vec3(0.075, 0.1, 0.19), night);
}`;

/** Over the picture of the map, before it goes on the parchment. */
export const COVER_IT = /* glsl */ `
if (foggy > 0.5) {
  vec2 seen = veilAt(vSquare, 0.42);
  vec3 wind = mistAt(vSquare);
  // What is out of the known part has no image at all, so from near nothing of it can be seen through the fog.
  float known = seen.g + ((wind.y - 0.5) * 0.5 + (wind.z - 0.5) * 0.16) * (1.0 - 0.45 * tight);
  float cover = 1.0 - smoothstep(0.22 + 0.3 * tight, 0.8 + 0.16 * tight, known);
  float haze = 1.0 - smoothstep(0.2, 0.8, seen.r + (wind.y - 0.5) * 0.4);
  float shade = 1.0 - smoothstep(0.2, 0.85, veilAt(vSquare - vec2(0.12, 0.16), 0.5).g);
  vec3 fog = fogColor(wind);
  vec3 under = picture * (1.0 - 0.6 * shade);
  float grey = dot(under, vec3(0.3, 0.59, 0.11));
  under = mix(under, mix(vec3(grey), fog, 0.3), haze * 0.62);
  float seeThrough = 0.6 * through;
  picture = mix(mix(under, picture, seeThrough * cover), fog, cover * (1.0 - seeThrough));
  if (through > 0.5) {
    // The DM has to know where it ends, although it moves.
    float edge = veilAt(vSquare, 0.1).g - 0.5;
    float line = 1.0 - smoothstep(0.8, 2.0, abs(edge) / max(fwidth(edge), 0.004));
    float dash = step(0.5, fract((vSquare.x + vSquare.y) * 1.6 - clock * 0.25));
    picture = mix(picture, mix(vec3(0.26, 0.01, 0.005), vec3(1.0, 0.67, 0.13), dash), line * 0.95);
  }
}`;

/** The fog of the map that is open. It opens from where it was already open, and closes everywhere at once. */
export class Veil {
  readonly uniforms = {
    veil: { value: null as DataTexture | null },
    mist: { value: null as Texture | null },
    /** How many squares wide and high the map is. */
    cells: { value: null as unknown },
    foggy: { value: 0 },
    /** 1 for whoever sees what is under it. */
    through: { value: 0 },
    /** 1 when the fog has to come a little over what is known, and 0 when what is known has to be seen up to its edge. */
    tight: { value: 0 },
  } satisfies Record<string, IUniform>;

  private mesh?: Mesh;
  /** How open each cell is now, from 0 to 1, and how much it is known. */
  private open = new Float32Array();
  private known = new Float32Array();
  private wait = new Float32Array();
  private goal?: { clear: Uint8Array; known: Uint8Array };
  private moving = false;

  constructor(mist: Texture, size: unknown, isTight = false) {
    this.uniforms.tight.value = isTight ? 1 : 0;
    this.uniforms.mist.value = mist;
    this.uniforms.cells.value = size;
  }

  /** Whether there is any, because it never stops moving. */
  get isThere(): boolean {
    return this.uniforms.foggy.value > 0;
  }

  /**
   * At once, for a map that is still on its way or for whoever does not want movement. When somebody goes by, each cell
   * can also wait for them, in seconds.
   */
  cover(cover: Cover | undefined, atOnce: boolean, waits?: (x: number, y: number) => number): void {
    this.uniforms.foggy.value = cover ? 1 : 0;
    if (!cover) {
      this.goal = undefined;
      this.mesh = undefined;
      this.moving = false;
      return;
    }
    this.uniforms.through.value = cover.through ? 1 : 0;
    const { mesh } = cover.clear;
    const known = cover.clear.with(cover.dim).cells;
    const isNew = this.mesh?.columns !== mesh.columns || this.mesh.rows !== mesh.rows;
    if (isNew) {
      this.mesh = mesh;
      this.open = new Float32Array(known.length);
      this.known = new Float32Array(known.length);
      this.wait = new Float32Array(known.length);
      this.uniforms.veil.value?.dispose();
      this.uniforms.veil.value = canvas(mesh);
    } else if (!atOnce) {
      this.wait = waits ? this.waiting(known, waits) : this.spreading(known);
    }
    this.goal = { clear: cover.clear.cells, known };
    if (isNew || atOnce) {
      this.open.set(this.goal.clear);
      this.known.set(known);
      this.wait.fill(0);
      this.paint();
    }
    this.moving = true;
  }

  advance(seconds: number): boolean {
    const { goal, open, known, wait } = this;
    if (!goal || !this.moving) {
      return false;
    }
    let left = false;
    const [up, down] = [seconds / OPENS, seconds / CLOSES];
    for (let i = 0; i < known.length; i++) {
      if (wait[i] > 0) {
        wait[i] -= seconds;
        left = true;
      } else if (known[i] !== goal.known[i] || open[i] !== goal.clear[i]) {
        known[i] = clamp(goal.known[i], known[i] - down, known[i] + up);
        open[i] = clamp(goal.clear[i], open[i] - down, open[i] + up);
        left = true;
      }
    }
    this.moving = left;
    this.paint();
    return left;
  }

  dispose(): void {
    this.uniforms.veil.value?.dispose();
    this.uniforms.mist.value?.dispose();
  }

  private paint(): void {
    const texture = this.uniforms.veil.value!;
    const data = texture.image.data as Uint8Array;
    for (let i = 0; i < this.known.length; i++) {
      data[2 * i] = this.open[i] * 255;
      data[2 * i + 1] = this.known[i] * 255;
    }
    texture.needsUpdate = true;
  }

  private waiting(known: Uint8Array, waits: (x: number, y: number) => number) {
    const { columns, cell } = this.mesh!;
    return Float32Array.from(known, (isKnown, i) => {
      if (!isKnown || this.known[i]) {
        return 0;
      }
      return waits(((i % columns) + 0.5) * cell, (Math.floor(i / columns) + 0.5) * cell);
    });
  }

  /** How long each new cell waits: the ones that are far from what was already open are the last ones. */
  private spreading(known: Uint8Array): Float32Array<ArrayBuffer> {
    const { columns } = this.mesh!;
    const wait = new Float32Array(known.length);
    const isNew = (i: number) => known[i] === 1 && this.known[i] === 0;
    let edge: number[] = [];
    for (let i = 0; i < known.length; i++) {
      if (isNew(i) && this.beside(i, columns).some((other) => this.known[other] > 0)) {
        wait[i] = 1 / SPREADS;
        edge.push(i);
      }
    }
    for (let far = 2; edge.length; far++) {
      const next: number[] = [];
      for (const i of edge) {
        for (const other of this.beside(i, columns)) {
          if (!wait[other] && isNew(other)) {
            wait[other] = Math.min(LONGEST_WAIT, far / SPREADS);
            next.push(other);
          }
        }
      }
      edge = next;
    }
    return wait;
  }

  private beside(i: number, columns: number): number[] {
    const column = i % columns;
    return [
      ...(column > 0 ? [i - 1] : []),
      ...(column < columns - 1 ? [i + 1] : []),
      ...(i >= columns ? [i - columns] : []),
      ...(i + columns < this.known.length ? [i + columns] : []),
    ];
  }
}

function canvas({ columns, rows }: Mesh): DataTexture {
  const texture = new DataTexture(
    new Uint8Array(2 * columns * rows),
    columns,
    rows,
    RGFormat,
    UnsignedByteType,
  );
  texture.magFilter = texture.minFilter = LinearFilter;
  // Its rows can have an odd number of bytes.
  texture.unpackAlignment = 1;
  return texture;
}
