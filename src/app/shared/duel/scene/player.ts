import type { DuelScene } from './duel-scene';

/** How much smaller the picture is each time that the device cannot keep up. */
const SCALES = [1, 0.8, 0.62, 0.48];
/** More pixels than these do not make it look better. */
const MOST_PIXELS = 1_000_000;

// How long a picture takes, in milliseconds.
/** A faster screen only gets one picture of each two. */
const SHORTEST = 11.5;
const COMFORTABLE = 24;
const TOO_SLOW = 48;

/** How long it is watched before deciding, and how long it is left alone after a change, in milliseconds. */
const WATCHED = 1000;
const SETTLING = 700;
/** How long the sun takes to set, in seconds. */
const DUSK = 1.4;

/** Shows the scene without tiring the device: smaller if it is slow, and not at all if it is very slow. */
export class Player {
  private frame = 0;
  private last = 0;
  private scale = 0;
  /** How long the last pictures took, and the time since the size changed. */
  private spans: number[] = [];
  private settled = 0;
  private hour: number;
  private width = 0;
  private height = 0;

  constructor(
    private readonly scene: Pick<DuelScene, 'hour' | 'resize' | 'advance' | 'render'>,
    private night: boolean,
    private readonly giveUp: () => void,
  ) {
    this.hour = night ? 1 : 0;
    scene.hour(this.hour);
  }

  play(): void {
    if (!this.frame) {
      this.last = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  resize(width: number, height: number): void {
    if (width && height) {
      [this.width, this.height] = [width, height];
      const ratio = Math.min(devicePixelRatio, Math.sqrt(MOST_PIXELS / (width * height)));
      this.scene.resize(width, height, ratio * SCALES[this.scale]);
      // Without this it would be empty until the next picture.
      this.scene.render();
    }
  }

  /** The sun sets little by little, or at once if nothing is moving. */
  setNight(night: boolean): void {
    this.night = night;
    if (!this.frame) {
      this.hour = night ? 1 : 0;
      this.scene.hour(this.hour);
      this.scene.render();
    }
  }

  private readonly tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const passed = now - this.last;
    if (passed < SHORTEST) {
      return;
    }
    const first = !this.last;
    this.last = now;
    if (first) {
      return;
    }
    const seconds = Math.min(passed / 1000, 0.05);
    this.turnTheDay(seconds);
    this.scene.advance(seconds);
    this.scene.render();
    this.watch(passed);
  };

  private turnTheDay(seconds: number): void {
    const change = seconds / DUSK;
    const hour = this.night ? Math.min(this.hour + change, 1) : Math.max(this.hour - change, 0);
    if (hour !== this.hour) {
      this.hour = hour;
      this.scene.hour(hour * hour * (3 - 2 * hour));
    }
  }

  private watch(passed: number): void {
    this.settled += passed;
    if (this.settled < SETTLING) {
      return;
    }
    this.spans.push(passed);
    if (this.settled < SETTLING + WATCHED) {
      return;
    }
    // The one in the middle, because a single pause of the page means nothing.
    const usual = this.spans.sort((a, b) => a - b)[this.spans.length >> 1];
    const smallest = SCALES.length - 1;
    this.spans = [];
    this.settled = SETTLING;
    if (usual > COMFORTABLE && this.scale < smallest) {
      this.scale = usual > TOO_SLOW ? smallest : this.scale + 1;
      this.settled = 0;
      this.resize(this.width, this.height);
    } else if (usual > TOO_SLOW) {
      this.giveUp();
    }
  }
}
