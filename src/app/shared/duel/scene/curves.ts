export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/** Goes gently from 0 to 1 while the value goes from one side to the other. */
export function smooth(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export function clamp(value: number, least: number, most: number): number {
  return Math.max(least, Math.min(most, value));
}

/** The part of a number after the point, also for the negative ones. */
export function fraction(value: number): number {
  return value - Math.floor(value);
}

export type Key = readonly [when: number, value: number];

/** A line that goes smoothly through some points. */
export class Track {
  private readonly slopes: number[];

  constructor(
    private readonly keys: readonly Key[],
    first?: number,
    last?: number,
  ) {
    this.slopes = keys.map((_, i) => {
      const before = keys[Math.max(i - 1, 0)];
      const after = keys[Math.min(i + 1, keys.length - 1)];
      return (after[1] - before[1]) / (after[0] - before[0]);
    });
    this.slopes[0] = first ?? this.slopes[0];
    this.slopes[keys.length - 1] = last ?? this.slopes[keys.length - 1];
  }

  at(when: number): number {
    const { keys, slopes } = this;
    let i = 0;
    while (i < keys.length - 2 && when > keys[i + 1][0]) {
      i++;
    }
    const [[t0, v0], [t1, v1]] = [keys[i], keys[i + 1]];
    const span = t1 - t0;
    const t = clamp((when - t0) / span, 0, 1);
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * v0 +
      (t3 - 2 * t2 + t) * span * slopes[i] +
      (3 * t2 - 2 * t3) * v1 +
      (t3 - t2) * span * slopes[i + 1]
    );
  }
}

/** The same, for something that repeats: after the last point comes the first one again. */
export function loop(length: number, keys: readonly Key[]): (when: number) => number {
  const [first, second] = keys;
  const [beforeLast, last] = keys.slice(-2);
  const track = new Track([
    [beforeLast[0] - length, beforeLast[1]],
    [last[0] - length, last[1]],
    ...keys,
    [first[0] + length, first[1]],
    [second[0] + length, second[1]],
  ]);
  return (when) => track.at(fraction(when / length) * length);
}
