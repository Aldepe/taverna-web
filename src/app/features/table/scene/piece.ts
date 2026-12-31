import { Group, type Mesh, type Texture, Vector2 } from 'three';
import { Figure, type Workshop } from './figure';
import { Medal } from './medal';
import { type Mood } from '../../../shared/scene/mood';
import { clamp, ease, overshoot, Span, towards } from '../../../shared/scene/motion';

/** What has to be known of a token to draw it. The place is in squares, from the middle of the map. */
export interface Look {
  id: string;
  name: string;
  image?: string;
  x: number;
  z: number;
  size: number;
  /** In degrees, clockwise. */
  rotation: number;
  /** The colour of whoever plays with it. */
  colour: string;
  hidden: boolean;
  /** Without any points left. */
  fallen: boolean;
}

/** In somebody's hand, and in which colour everybody sees it. */
export interface Grip {
  x: number;
  z: number;
  colour: string;
}

/** What the rest of the scene has to show when a piece moves. */
export interface Steps {
  landed: (x: number, z: number, radius: number) => void;
  walked: (from: Vector2, to: Vector2, colour: string) => void;
}

/** How the table is while this moment is drawn. */
export interface Moment {
  seconds: number;
  /** From 0, the page, to 1, the table. */
  standing: number;
  /** There is no map under the pieces for a moment, so they wait in the air. */
  floating: boolean;
  still: boolean;
  shadows: boolean;
}

interface Trip {
  from: Vector2;
  to: Vector2;
  span: Span;
  hops: number;
}

const HELD = 0.85;
/** How long somebody takes to fall, and how long a blow shakes them, in seconds. */
const FALLING = 0.75;
const SHAKEN = 0.5;

/** A token of the scene, with its weight. */
export class Piece {
  readonly group = new Group();
  private readonly medal: Medal;
  private figure?: Figure;
  private readonly at = new Vector2();
  private height = 0;
  private fall = 0;
  private readonly tilt = new Vector2();
  private lift = 0;
  private turn = 0;
  private trip?: Trip;
  private born?: Span;
  private dying?: Span;
  private grip?: Grip;
  private grown = 1;
  private airborne = false;
  private down: number;
  private shock?: Span;
  private shaken = 0;
  chosen = false;

  constructor(
    private look: Look,
    private face: Texture,
    private readonly mood: Mood,
    private readonly workshop: Workshop,
    private readonly steps: Steps,
  ) {
    this.medal = new Medal(mood);
    this.group.add(this.medal.mesh);
    this.at.set(look.x, look.z);
    this.turn = look.rotation;
    this.down = look.fallen ? 1 : 0;
    this.dress();
  }

  get id(): string {
    return this.look.id;
  }

  get size(): number {
    return this.look.size;
  }

  get position(): { x: number; z: number; height: number } {
    return { x: this.at.x, z: this.at.y, height: this.height };
  }

  get fallen(): boolean {
    return this.look.fallen;
  }

  /** From 0, while it appears, to 1. */
  get grownUp(): number {
    return this.grown;
  }

  get gone(): boolean {
    return !!this.dying && this.grown <= 0;
  }

  get leaving(): boolean {
    return !!this.dying;
  }

  /** The meshes that a finger can touch on the table. */
  get solid(): Mesh[] {
    return this.figure?.solid ?? [];
  }

  /** Somebody has hit it. */
  shake(): void {
    this.shock = new Span(SHAKEN);
  }

  /** It can wait for the map to get there. */
  appear(wait: number): void {
    this.born = new Span(0.5, wait);
    this.grown = 0;
  }

  leave(): void {
    this.dying = new Span(0.22);
  }

  /** What the token is like now. If it has another place, it goes there. */
  update(look: Look, face: Texture): void {
    const before = this.look;
    this.look = look;
    if (
      face !== this.face ||
      look.colour !== before.colour ||
      look.hidden !== before.hidden ||
      look.fallen !== before.fallen ||
      look.size !== before.size
    ) {
      this.face = face;
      this.dress();
    }
    if (!this.grip && (look.x !== before.x || look.z !== before.z)) {
      this.go();
    }
  }

  setFace(face: Texture): void {
    this.face = face;
    this.dress();
  }

  hold(grip: Grip | undefined): void {
    const letGo = this.grip && !grip;
    this.grip = grip;
    if (grip) {
      this.trip = undefined;
      this.airborne = true;
    } else if (letGo) {
      this.go();
    }
  }

  /** With another map or another grid, everything is somewhere else, and there is no way to walk there. */
  place({ x, z }: { x: number; z: number }): void {
    this.look = { ...this.look, x, z };
    this.trip = undefined;
    this.at.set(x, z);
  }

  touches(x: number, z: number): boolean {
    return !this.dying && Math.hypot(x - this.at.x, z - this.at.y) < this.look.size * 0.48;
  }

  /** Whether it is still moving. */
  advance(moment: Moment): boolean {
    const { seconds, standing, still, shadows } = moment;
    if (standing > 0 && !this.figure) {
      this.figure = new Figure(this.workshop);
      this.group.add(this.figure.group);
      this.dress();
    }
    if (this.figure) {
      this.figure.shadows = shadows;
    }
    const before = this.at.clone();
    const flying = this.travel(seconds, standing);
    const speed = this.at.clone().sub(before).divideScalar(Math.max(seconds, 0.001));
    const weighing = this.weigh(moment, flying, speed);
    const growing = this.grow(seconds, still);
    const suffering = this.suffer(seconds, still);
    this.pose(standing);
    const going = !!this.trip || !!this.grip || this.at.distanceTo(before) > 0.0005;
    return weighing || growing || suffering || going;
  }

  dispose(): void {
    this.medal.dispose();
    this.figure?.dispose();
  }

  get shade(): Mesh | undefined {
    return this.figure?.shade;
  }

  private dress(): void {
    const { colour, hidden, size, fallen } = this.look;
    this.medal.face = this.face;
    this.medal.dress(colour, hidden);
    // The big ones go under the small ones.
    this.medal.mesh.renderOrder = 20 - size;
    this.figure?.dress(this.face, colour, hidden, fallen);
  }

  /** From wherever it is to its place. If it was put down near, it only settles. */
  private go(): void {
    const to = new Vector2(this.look.x, this.look.z);
    const far = this.at.distanceTo(to);
    if (far < 0.9) {
      this.trip = undefined;
      return;
    }
    const from = this.at.clone();
    const hops = Math.max(1, Math.round(far));
    this.trip = { from, to, hops, span: new Span(Math.min(0.4 + far * 0.09, 1.6)) };
    this.steps.walked(from, to, this.look.colour);
  }

  /** Gives back how high the journey takes it, from 0 to 1. */
  private travel(seconds: number, standing: number): number {
    const { grip, trip, look } = this;
    if (grip) {
      this.at.lerp(new Vector2(grip.x, grip.z), towards(26, seconds));
      return 0;
    }
    if (!trip) {
      this.at.lerp(new Vector2(look.x, look.z), towards(17, seconds));
      return 0;
    }
    const passed = Math.min(1, trip.span.pass(seconds));
    if (passed === 1) {
      this.trip = undefined;
      this.at.copy(trip.to);
      this.airborne = true;
      return 0;
    }
    if (standing > 0.5) {
      // On the table it goes square by square, as whoever counts them would move it.
      const along = passed * trip.hops;
      const step = Math.floor(along);
      this.at.lerpVectors(trip.from, trip.to, (step + ease(along - step)) / trip.hops);
      return Math.sin((along - step) * Math.PI) * 0.5;
    }
    this.at.lerpVectors(trip.from, trip.to, ease(passed));
    return Math.sin(passed * Math.PI) ** 0.7;
  }

  /** It goes up when somebody takes it, and it falls and bounces when they let go. */
  private weigh(moment: Moment, flying: number, speed: Vector2): boolean {
    const { seconds, floating, still } = moment;
    const wanted = floating ? 1.6 : this.grip ? HELD : flying * 0.75;
    this.lift += ((this.grip ? 1 : flying * 0.6) - this.lift) * towards(16, seconds);
    if (still) {
      [this.height, this.fall, this.lift] = [wanted, 0, this.grip ? 1 : 0];
      this.tilt.set(0, 0);
      this.turn = this.look.rotation;
      return false;
    }
    const pull = (wanted - this.height) * (wanted > this.height ? 260 : 210);
    this.fall += (pull - this.fall * (wanted > 0.01 ? 26 : 13)) * seconds;
    this.height += this.fall * seconds;
    if (this.height < 0) {
      if (this.airborne && this.fall < -1.6) {
        this.steps.landed(this.at.x, this.at.y, this.look.size * 0.46);
      }
      this.airborne = false;
      this.height = 0;
      this.fall = Math.abs(this.fall) < 1.2 ? 0 : -this.fall * 0.34;
    }
    const loose = Math.min(1, this.height * 3);
    const lean = towards(9, seconds);
    this.tilt.x += (clamp(speed.y * 0.04, -0.42, 0.42) * loose - this.tilt.x) * lean;
    this.tilt.y += (clamp(-speed.x * 0.04, -0.42, 0.42) * loose - this.tilt.y) * lean;
    // It turns by the short way.
    const turn = ((this.look.rotation - this.turn + 540) % 360) - 180;
    this.turn += turn * towards(12, seconds);
    return (
      Math.abs(wanted - this.height) > 0.002 ||
      Math.abs(this.fall) > 0.01 ||
      this.lift > 0.004 ||
      this.tilt.length() > 0.002 ||
      Math.abs(turn) > 0.2
    );
  }

  private grow(seconds: number, still: boolean): boolean {
    if (this.dying) {
      this.grown = still ? 0 : 1 - Math.min(1, this.dying.pass(seconds));
      return true;
    }
    if (this.born) {
      const passed = still ? 1 : clamp(this.born.pass(seconds), 0, 1);
      this.grown = overshoot(passed);
      if (passed === 1) {
        this.born = undefined;
      }
      return true;
    }
    return false;
  }

  /** A blow, and falling after the last one. */
  private suffer(seconds: number, still: boolean): boolean {
    const goal = this.look.fallen ? 1 : 0;
    const before = this.down;
    const step = still ? 1 : seconds / FALLING;
    this.down = clamp(goal, before - step, before + step);
    this.shaken = 0;
    if (this.shock) {
      const passed = this.shock.pass(seconds);
      this.shaken = still || passed >= 1 ? 0 : 1 - passed;
      if (!this.shaken) {
        this.shock = undefined;
      }
    }
    return this.down !== goal || before !== this.down || !!this.shock;
  }

  private pose(standing: number): void {
    const { group, medal, figure, look, grip } = this;
    const { size } = look;
    const turn = (this.turn * Math.PI) / 180;
    const jolt = Math.sin(this.shaken * 26) * this.shaken * 0.13 * size;
    group.position.set(this.at.x + jolt, this.height * standing + 0.004, this.at.y);
    group.scale.setScalar(Math.max(0.0001, this.grown) * size);
    const up = 1 + this.lift * 0.07;
    medal.mesh.scale.set(up, 1, up);
    medal.mesh.position.y = 0.01 / size;
    medal.pose(this.lift, turn, 1 - ease(standing), this.chosen, grip?.colour);
    if (grip || this.trip) {
      medal.mesh.renderOrder = 30;
    } else {
      medal.mesh.renderOrder = 20 - size;
    }
    medal.suffer(this.down, this.shaken);
    if (figure) {
      figure.stand(ease(standing), this.height, this.down);
      figure.group.rotation.set(this.tilt.x, 0, this.tilt.y + jolt * 1.6);
      const wide = size * 0.6 * (1 + this.height * 0.25) * Math.max(0.0001, this.grown);
      figure.shade.scale.set(wide, 1, wide);
      figure.shade.position.set(
        this.at.x + this.height * 0.42 + 0.03 * size,
        0.011,
        this.at.y - this.height * 0.4 + 0.02 * size,
      );
    }
  }
}
