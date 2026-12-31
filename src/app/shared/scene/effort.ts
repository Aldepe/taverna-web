/** What is asked of a graphics card, from more to less. */
const LEVELS = [
  { sharpest: 2, shadows: true },
  { sharpest: 1.5, shadows: true },
  { sharpest: 1, shadows: true },
  { sharpest: 1, shadows: false },
];

/** Under thirty pictures each second, it is noticed. */
const SLOW = 34;
const PICTURES = 30;

/**
 * Asks for less when the graphics card of this device falls behind. It never goes back to asking for more, because
 * whoever is looking would see it change all the time.
 */
export class Effort {
  private level = 0;
  private times: number[] = [];

  get sharpest(): number {
    return LEVELS[this.level].sharpest;
  }

  get shadows(): boolean {
    return LEVELS[this.level].shadows;
  }

  /** How long the last picture has taken, while something moves. Says whether from now on it asks for less. */
  took(milliseconds: number): boolean {
    this.times.push(milliseconds);
    if (this.times.length < PICTURES) {
      return false;
    }
    const middle = this.times.sort((a, b) => a - b)[PICTURES / 2];
    this.times = [];
    if (middle < SLOW || this.level === LEVELS.length - 1) {
      return false;
    }
    this.level++;
    return true;
  }
}
