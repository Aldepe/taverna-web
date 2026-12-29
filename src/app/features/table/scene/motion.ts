export const clamp = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));
export const mix = (from: number, to: number, how: number) => from + (to - from) * how;
export const ease = (t: number) => t * t * (3 - 2 * t);
/** Goes a little too far and comes back, as things with weight do. */
export const overshoot = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
/** Which part of the way to go now, to get there softly whatever the speed of the screen is. */
export const towards = (speed: number, seconds: number) => 1 - Math.exp(-seconds * speed);

/** Something that lasts a while: from 0 to 1, and undefined when it is over. */
export class Span {
  private time = 0;

  constructor(
    private readonly length: number,
    wait = 0,
  ) {
    this.time = -wait;
  }

  /** How far it is now. It is below 0 while it has not begun. */
  pass(seconds: number): number {
    this.time += seconds;
    return this.length ? this.time / this.length : 1;
  }
}
