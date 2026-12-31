import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { Place } from '../geometry/grid';
import { clamp, towards } from './motion';

/** How much of the picture is under other things, in pixels. The map stays in what is left. */
export interface Margins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A map as the scene understands it: each square is one unit, and the middle of the map is the middle of the world. */
export interface Measures {
  width: number;
  height: number;
  /** How many pixels of the image a square has. */
  square: number;
}

interface View {
  x: number;
  z: number;
  far: number;
  tilt: number;
  /** How far the middle of what is free is from the middle of the screen, in pixels. */
  right: number;
  down: number;
}

const ANGLE = 28;
/** The fewest squares that can be seen from top to bottom. */
const CLOSEST = 4;
const TILTED = 0.92;

/** From where the table is seen. It goes softly to where it is told. */
export class Eye {
  readonly camera = new PerspectiveCamera(ANGLE);
  private readonly now: View = { x: 0, z: 0, far: 30, tilt: 0, right: 0, down: 0 };
  private readonly goal: View = { ...this.now };
  private readonly ray = new Raycaster();
  private readonly table = new Plane(new Vector3(0, 1, 0), 0);
  private margins: Margins = { left: 0, right: 0, top: 0, bottom: 0 };
  private measures: Measures = { width: 1, height: 1, square: 1 };
  private width = 1;
  private height = 1;
  /** Nobody has moved it since the whole map was shown, so if the window changes it is shown again. */
  private fitted = true;
  private widest = 30;
  /** Some maps begin filling everything that is free, although a part of them is left out. */
  constructor(private readonly fills = false) {}

  /** How far it is from standing upright over the map, from 0 to 1. */
  get tilt(): number {
    return this.now.tilt / TILTED;
  }

  get far(): number {
    return this.now.far;
  }

  get target(): { x: number; z: number } {
    return this.now;
  }

  /** How much of the world is in a pixel of the screen, for each step away from the camera. */
  get pixel(): number {
    return (2 * HALF) / this.height;
  }

  resize(width: number, height: number, margins: Margins): void {
    if (width === this.width && height === this.height) {
      // Only what is around it has changed, so there is no hurry.
      this.leave(margins);
      if (this.fitted) {
        this.fit();
      }
      return;
    }
    Object.assign(this, { width, height });
    this.camera.aspect = width / height;
    this.leave(margins);
    Object.assign(this.now, { right: this.goal.right, down: this.goal.down });
    this.look();
    if (this.fitted) {
      this.fit(true);
    }
  }

  measure(measures: Measures): void {
    this.measures = measures;
    this.fit(true);
  }

  /** The squares have another size, but whoever is looking at them does not move. */
  rescale(measures: Measures): void {
    const by = this.measures.square / measures.square;
    this.measures = measures;
    for (const view of [this.now, this.goal]) {
      Object.assign(view, { x: view.x * by, z: view.z * by, far: view.far * by });
    }
    this.look();
  }

  /** The whole map, as big as possible. */
  fit(atOnce = false): void {
    const { left, right, top, bottom } = this.margins;
    const { width, height, square } = this.measures;
    // On the table, the edge of the parchment is also there.
    const edge = this.goal.tilt ? 1.8 : 0;
    const across = (width / square + edge) / Math.max(1, this.width - left - right);
    const down = (height / square + edge) / Math.max(1, this.height - top - bottom);
    this.goal.x = 0;
    this.goal.z = this.goal.tilt ? 0.6 : 0;
    const whole = this.fills && !this.goal.tilt ? Math.min(across, down) : Math.max(across, down);
    this.goal.far = (whole * this.height) / (2 * HALF);
    this.widest = (Math.max(across, down) * this.height) / (2 * HALF);
    this.fitted = true;
    if (atOnce) {
      Object.assign(this.now, this.goal);
      this.look();
    }
  }

  /** The page and the table do not have the same things around the map. */
  lean(tilted: boolean, margins: Margins, atOnce: boolean): void {
    this.goal.tilt = tilted ? TILTED : 0;
    this.leave(margins);
    this.fit(atOnce);
  }

  /** With a place of the screen, whatever is under it stays there. */
  zoom(by: number, at?: Place): void {
    const before = at && this.under(at, this.goal);
    const whole = this.goal.far;
    this.goal.far = clamp(whole * by, CLOSEST / (2 * HALF), this.farthest());
    if (at && before) {
      const after = this.under(at, this.goal);
      this.goal.x += before.x - after.x;
      this.goal.z += before.z - after.z;
    }
    this.stayNear();
    this.fitted = false;
  }

  /** Goes to a place, and as near as it says: how many squares there are from top to bottom. */
  fly(place: Place, high: number): void {
    const { x, z } = this.toWorld(place);
    Object.assign(this.goal, { x, z, far: Math.max(CLOSEST, high) / (2 * HALF) });
    this.fitted = false;
  }

  /** Takes the map along with the finger, so it goes at once. */
  pan(from: Place, to: Place): void {
    const [a, b] = [this.under(from, this.goal), this.under(to, this.goal)];
    this.goal.x += a.x - b.x;
    this.goal.z += a.z - b.z;
    this.stayNear();
    this.now.x = this.goal.x;
    this.now.z = this.goal.z;
    this.fitted = false;
  }

  /** Goes there only if it is not on the screen, for whoever moves with the keyboard. */
  show(place: Place): void {
    const { x, y } = this.over(place);
    const { left, right, top, bottom } = this.margins;
    const near = 40;
    const inside =
      x > left + near &&
      x < this.width - right - near &&
      y > top + near &&
      y < this.height - bottom - near;
    if (!inside) {
      const { x: wx, z } = this.toWorld(place);
      Object.assign(this.goal, { x: wx, z });
      this.fitted = false;
    }
  }

  /** The place of the map that is under one of the screen. */
  placeAt(at: Place): Place {
    return this.toPlace(this.under(at, this.now));
  }

  /** The place of the screen where one of the map is seen, or something at some height over it. */
  over(place: Place, height = 0): Place {
    const { x, z } = this.toWorld(place);
    const at = new Vector3(x, height, z).project(this.camera);
    return { x: ((at.x + 1) / 2) * this.width, y: ((1 - at.y) / 2) * this.height };
  }

  /** How far it is when the whole map is seen, to know how near it is now. */
  get whole(): number {
    return this.widest;
  }

  toPlace({ x, z }: { x: number; z: number }): Place {
    const { width, height, square } = this.measures;
    return { x: x * square + width / 2, y: z * square + height / 2 };
  }

  toWorld({ x, y }: Place): { x: number; z: number } {
    const { width, height, square } = this.measures;
    return { x: (x - width / 2) / square, z: (y - height / 2) / square };
  }

  /** How many pixels of the screen a square has, around a place. */
  scaleAt(place: Place): number {
    const { square } = this.measures;
    const [a, b] = [this.over(place), this.over({ x: place.x + square, y: place.y })];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** Whether it is still on its way. The slower it is, the more one sees of what there is between two places. */
  advance(seconds: number, speed = 11): boolean {
    const step = towards(speed, seconds);
    let left = 0;
    const { far } = this.now;
    const whole: View = { x: far, z: far, far, tilt: 1, right: this.width, down: this.height };
    for (const name of Object.keys(whole) as (keyof View)[]) {
      const gap = this.goal[name] - this.now[name];
      this.now[name] += gap * step;
      left = Math.max(left, Math.abs(gap) / whole[name]);
    }
    const arrived = left < 0.0004;
    if (arrived) {
      Object.assign(this.now, this.goal);
    }
    this.look();
    return !arrived;
  }

  private leave(margins: Margins): void {
    const { left, right, top, bottom } = margins;
    this.margins = margins;
    Object.assign(this.goal, { right: (left - right) / 2, down: (top - bottom) / 2 });
  }

  private farthest(): number {
    const { width, height, square } = this.measures;
    return Math.max(12, (Math.max(width, height) / square) * 4);
  }

  /** The middle of the screen never leaves the map. */
  private stayNear(): void {
    const { width, height, square } = this.measures;
    const [w, h] = [width / square / 2, height / square / 2];
    this.goal.x = clamp(this.goal.x, -w, w);
    this.goal.z = clamp(this.goal.z, -h, h);
  }

  private look(view: View = this.now): void {
    const { camera, width, height } = this;
    const [up, back] = [Math.cos(view.tilt), Math.sin(view.tilt)];
    camera.position.set(view.x, up * view.far, view.z + back * view.far);
    camera.up.set(0, back, -up);
    camera.lookAt(view.x, 0, view.z);
    camera.near = view.far * 0.05;
    camera.far = view.far * 5;
    camera.setViewOffset(width, height, -view.right, -view.down, width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  private under(at: Place, view: View): Vector3 {
    this.look(view);
    const point = new Vector2((at.x / this.width) * 2 - 1, 1 - (at.y / this.height) * 2);
    this.ray.setFromCamera(point, this.camera);
    const hit = this.ray.ray.intersectPlane(this.table, new Vector3());
    this.look();
    // When it is tilted, over the horizon there is no table.
    return hit ?? new Vector3(view.x, 0, view.z);
  }
}

const HALF = Math.tan((ANGLE * Math.PI) / 360);
