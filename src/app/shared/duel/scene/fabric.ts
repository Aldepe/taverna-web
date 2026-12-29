import { DataTexture, FloatType, NearestFilter, RGBAFormat, type Vector3 } from 'three';

/** Something round that the threads cannot go through. */
export interface Ball {
  at: Vector3;
  radius: number;
}

export interface Weave {
  /** How long a thread is, in metres. */
  length: (thread: number) => number;
  /** For a cloth, how far a thread is from the next one at each knot. A bunch of hairs does not have it. */
  apart?: (thread: number, knot: number) => number;
  /** How much it resists being bent, from 0 to 1. */
  stiff: number;
  /** How much the air takes it along. */
  light: number;
  /** How strong it flaps. */
  flap: number;
}

const GRAVITY = -9.8;
const STEP = 1 / 100;
const ROUNDS = 4;

/** Threads that hang from their first knot and move with the air: hairs, a cape or a pennon. */
export class Fabric {
  /** Where the knots are, for the graphics card: one row per thread. */
  readonly texture: DataTexture;
  private readonly at: Float32Array;
  private readonly speed: Float32Array;
  private readonly before: Float32Array;
  private readonly hooks: Float32Array;
  private readonly outs: Float32Array;
  private readonly ties: { a: number; b: number; length: number; force: number }[] = [];
  private settled = false;

  constructor(
    readonly threads: number,
    readonly knots: number,
    private readonly weave: Weave,
  ) {
    this.at = new Float32Array(threads * knots * 4);
    this.speed = new Float32Array(this.at.length);
    this.before = new Float32Array(this.at.length);
    this.hooks = new Float32Array(threads * 3);
    this.outs = new Float32Array(threads * 4);
    this.texture = new DataTexture(this.at, knots, threads, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    const tie = (a: number, b: number, length: number, force: number) =>
      this.ties.push({ a: a * 4, b: b * 4, length, force });
    for (let thread = 0; thread < threads; thread++) {
      const span = weave.length(thread) / (knots - 1);
      for (let knot = 0; knot < knots; knot++) {
        const i = thread * knots + knot;
        if (knot + 2 < knots) {
          tie(i, i + 2, span * 2, weave.stiff);
        }
        if (weave.apart && thread + 1 < threads) {
          const side = weave.apart(thread, knot);
          tie(i, i + knots, side, 0.8);
          if (thread + 2 < threads) {
            tie(i, i + knots * 2, side * 2, 0.22);
          }
          if (knot + 1 < knots) {
            tie(i, i + knots + 1, Math.hypot(side, span), 0.3);
            tie(i + 1, i + knots, Math.hypot(side, span), 0.3);
          }
        }
        if (knot + 1 < knots) {
          tie(i, i + 1, span, 1);
        }
      }
    }
  }

  /** Where a thread hangs from, and the direction in which it comes out if it has one. */
  hook(thread: number, { x, y, z }: Vector3, out?: Vector3): void {
    this.hooks.set([x, y, z], thread * 3);
    if (out) {
      this.outs.set([out.x, out.y, out.z, 1], thread * 4);
    }
  }

  /** Lets some time go by. */
  blow(seconds: number, time: number, wind: Vector3, balls: Ball[] = []): void {
    if (!this.settled) {
      this.settle();
    }
    const steps = Math.min(Math.ceil(seconds / STEP), 8);
    for (let step = 1; step <= steps; step++) {
      this.step(seconds / steps, time, wind, balls, 1 / (steps - step + 1));
    }
    this.texture.needsUpdate = true;
  }

  private step(h: number, time: number, wind: Vector3, balls: Ball[], share: number): void {
    const { at, speed, before, hooks, knots, threads } = this;
    const { light, flap } = this.weave;
    before.set(at);
    const kept = Math.exp(-light * h);
    for (let thread = 0; thread < threads; thread++) {
      const root = thread * knots * 4;
      for (let axis = 0; axis < 3; axis++) {
        at[root + axis] += (hooks[thread * 3 + axis] - at[root + axis]) * share;
      }
      for (let knot = 1; knot < knots; knot++) {
        const i = root + knot * 4;
        const along = knot / (knots - 1);
        const swing = knot * 0.85 - time * 13 + thread * 0.35;
        const flaps = flap * along;
        speed[i] = wind.x + (speed[i] - wind.x) * kept;
        speed[i + 1] =
          wind.y +
          (speed[i + 1] - wind.y) * kept +
          (GRAVITY + flaps * Math.sin(swing * 0.8 + 1)) * h;
        speed[i + 2] = wind.z + (speed[i + 2] - wind.z) * kept + flaps * 1.4 * Math.sin(swing) * h;
        at[i] += speed[i] * h;
        at[i + 1] += speed[i + 1] * h;
        at[i + 2] += speed[i + 2] * h;
      }
    }
    for (let round = 0; round < ROUNDS; round++) {
      this.comeOut();
      this.pull();
      this.keepOut(balls);
    }
    for (let i = 0; i < at.length; i++) {
      speed[i] = (at[i] - before[i]) / h;
    }
  }

  /** Close to its root a hair is stiff. */
  private comeOut(): void {
    const { at, outs, knots, threads, weave } = this;
    for (let thread = 0; thread < threads; thread++) {
      if (outs[thread * 4 + 3]) {
        const root = thread * knots * 4;
        const span = weave.length(thread) / (knots - 1);
        for (let axis = 0; axis < 3; axis++) {
          const wanted = at[root + axis] + outs[thread * 4 + axis] * span;
          at[root + 4 + axis] += (wanted - at[root + 4 + axis]) * 0.4;
        }
      }
    }
  }

  /** Brings the knots back to the distance that their ties allow. */
  private pull(): void {
    const { at, knots } = this;
    for (const { a, b, length, force } of this.ties) {
      const dx = at[b] - at[a];
      const dy = at[b + 1] - at[a + 1];
      const dz = at[b + 2] - at[a + 2];
      const apart = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const fix = ((apart - length) / apart) * force;
      // A hook does not move, so what hangs from it does all the way.
      const hookedA = (a / 4) % knots === 0;
      const hookedB = (b / 4) % knots === 0;
      const forA = hookedA ? 0 : hookedB ? 1 : 0.5;
      const forB = hookedB ? 0 : hookedA ? 1 : 0.5;
      at[a] += dx * fix * forA;
      at[a + 1] += dy * fix * forA;
      at[a + 2] += dz * fix * forA;
      at[b] -= dx * fix * forB;
      at[b + 1] -= dy * fix * forB;
      at[b + 2] -= dz * fix * forB;
    }
  }

  private keepOut(balls: Ball[]): void {
    const { at, knots } = this;
    for (const { at: center, radius } of balls) {
      for (let i = 0; i < at.length; i += 4) {
        const dx = at[i] - center.x;
        const dy = at[i + 1] - center.y;
        const dz = at[i + 2] - center.z;
        const square = dx * dx + dy * dy + dz * dz;
        if (square < radius * radius && (i / 4) % knots > 0) {
          const out = radius / Math.sqrt(square || 1e-6) - 1;
          at[i] += dx * out;
          at[i + 1] += dy * out;
          at[i + 2] += dz * out;
        }
      }
    }
  }

  /** The first time, the threads start stretched backwards from their hooks. */
  private settle(): void {
    for (let thread = 0; thread < this.threads; thread++) {
      const span = this.weave.length(thread) / (this.knots - 1);
      const [x, y, z] = this.hooks.subarray(thread * 3, thread * 3 + 3);
      for (let knot = 0; knot < this.knots; knot++) {
        this.at.set(
          [x - span * knot * 0.9, y - span * knot * 0.4, z, 1],
          (thread * this.knots + knot) * 4,
        );
      }
    }
    this.settled = true;
  }
}

/** For the shaders: the smooth curve that goes through the knots of a thread. */
export const THREADS = /* glsl */ `
uniform sampler2D threads;

vec3 knot(int thread, int knot) {
  return texelFetch(threads, ivec2(clamp(knot, 0, textureSize(threads, 0).x - 1), thread), 0).xyz;
}

// The place at some part of a thread, from 0 to 1, and its direction there.
vec3 along(int thread, float v, out vec3 way) {
  float place = clamp(v, 0.0, 0.9999) * float(textureSize(threads, 0).x - 1);
  int i = int(place);
  float t = place - float(i);
  vec3 a = knot(thread, i - 1), b = knot(thread, i), c = knot(thread, i + 1), d = knot(thread, i + 2);
  if (i == 0) a = 2.0 * b - c;
  vec3 k1 = (c - a) * 0.5, k2 = a - 2.5 * b + 2.0 * c - 0.5 * d, k3 = (d - a) * 0.5 + 1.5 * (b - c);
  way = k1 + t * (2.0 * k2 + 3.0 * t * k3);
  return b + t * (k1 + t * (k2 + t * k3));
}
`;
