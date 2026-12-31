import { NoToneMapping, Scene, type Texture, Vector2, VSMShadowMap, WebGLRenderer } from 'three';
import { lengthOf, Road } from '../../../core/atlas/roads';
import { Place } from '../../../shared/geometry/grid';
import { awayFrom } from '../../../shared/geometry/strokes';
import { Daylight } from '../../../shared/scene/daylight';
import { Effort } from '../../../shared/scene/effort';
import { Eye, Margins, Measures } from '../../../shared/scene/eye';
import { Ground, type Piece } from '../../../shared/scene/ground';
import { Haze } from '../../../shared/scene/haze';
import { Mood } from '../../../shared/scene/mood';
import { clamp, ease, mix } from '../../../shared/scene/motion';
import { Room } from '../../../shared/scene/room';
import { Sheet } from '../../../shared/scene/sheet';
import { mist, parchment, reflections, wood } from '../../../shared/scene/textures';
import { type Cover, Veil } from '../../../shared/scene/veil';
import { Cutouts, Stand } from './cutouts';
import { measuresOf } from './measures';
import { Names, Region } from './names';
import { Routes } from './routes';
import { Standard } from './standard';

/** What the scene needs to know of a map to draw it. */
export interface Land {
  id: string;
  image: string;
  width: number;
  height: number;
  /** Its image comes in pieces, because whoever is looking only knows a part of it. */
  inPieces: boolean;
}

/** The images come from outside, because here nothing knows where they are. */
export interface LandImages {
  map: (image: string, biggest: number) => Promise<Texture>;
  piece: (map: string) => Piece;
}

const DUSK = 0.9;
/** How long the page takes to become the table. */
const RISING = 1.1;
const CALM = 1000 / 24;
/** How many squares the group goes in a second, and between how many seconds a trip takes. */
const PACE = 2.6;
const [SHORTEST, LONGEST] = [1.4, 7];
/** How much before they get there one begins to see each place, in seconds. */
const AHEAD = 0.35;
/** How long one still sees by where they have come, in seconds. */
const LINGERS = 1.6;

interface Trip {
  line: readonly Place[];
  /** How far each of its places is from where it begins. */
  fars: readonly number[];
  long: number;
  time: number;
  lasts: number;
}

/** A map of the world: painted on the whole window, or on the table with its places standing on it. */
export class WorldStage {
  readonly eye = new Eye(true);
  /** After each picture, for the things that go over it. */
  drawn: () => void = () => undefined;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly mood = new Mood();
  private readonly light = new Daylight(this.scene);
  private readonly sheet: Sheet;
  private readonly veil: Veil;
  private readonly haze: Haze;
  private readonly cutouts: Cutouts;
  private readonly names: Names;
  private readonly routes: Routes;
  private readonly standard: Standard;
  private readonly effort = new Effort();
  private room?: Room;

  private land?: Land;
  private lands = 0;
  private ground?: Ground;
  private covered?: Cover;
  private covers = 0;
  private stands: readonly Stand[] = [];
  private regions: readonly Region[] = [];
  private roads: readonly Road[] = [];
  private banner?: Place;
  private isAtAPlace = false;
  private trip?: Trip;
  private busy = false;
  private prepared: Promise<unknown> = Promise.resolve();
  private ready = false;

  private frame = 0;
  private last = 0;
  private calm = false;
  private night = 0;
  private nightfall = 0;
  private standing = 0;
  private rising = 0;
  private margins: Margins = { left: 0, right: 0, top: 0, bottom: 0 };
  private size = { width: 1, height: 1 };

  constructor(
    canvas: HTMLCanvasElement,
    private readonly images: LandImages,
    /** For whoever asked their device for less movement. */
    private readonly still: boolean,
  ) {
    this.renderer = new WebGLRenderer({
      ...{ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' },
    });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.debug.checkShaderErrors = false;
    this.renderer.shadowMap.type = VSMShadowMap;
    this.renderer.setClearColor(0, 0);
    const size = new Vector2(1, 1);
    this.veil = new Veil(mist(this.renderer), size, true);
    this.sheet = new Sheet(this.mood, parchment(this.renderer), size, this.veil);
    this.haze = new Haze(this.veil, this.mood);
    this.cutouts = new Cutouts(this.mood);
    this.names = new Names(this.mood);
    this.routes = new Routes(this.mood, (place) => this.eye.toWorld(place));
    this.standard = new Standard(this.mood);
    this.scene.add(
      ...[this.sheet.mesh, this.names.group, this.routes.group],
      ...[this.cutouts.group, this.standard.mesh, this.haze.group],
    );
    this.eye.measure(EMPTY);
    this.prepare();
  }

  // What there is

  resize(width: number, height: number, margins: Margins): void {
    this.size = { width, height };
    this.margins = margins;
    this.sharpen();
    this.eye.resize(width, height, margins);
    this.wake();
  }

  private sharpen(): void {
    const { width, height } = this.size;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.effort.sharpest));
    this.renderer.setSize(width, height, false);
  }

  setNight(night: boolean, atOnce = false): void {
    this.nightfall = night ? 1 : 0;
    if (atOnce || this.still) {
      this.night = this.nightfall;
    }
    this.wake();
  }

  /** The page becomes the table, or the other way round. */
  stand(standing: boolean, atOnce = false): void {
    this.rising = standing ? 1 : 0;
    if (standing) {
      this.furnish();
    }
    if (atOnce || this.still) {
      this.standing = this.rising;
    }
    this.eye.lean(standing, this.margins, atOnce || this.still);
    this.wake();
  }

  /** Another map takes the place of the one that was there, as soon as its image arrives. */
  async open(land: Land | undefined, covered?: Cover): Promise<void> {
    const before = this.land;
    this.land = land;
    if (land && before?.id === land.id && before.inPieces === land.inPieces) {
      return;
    }
    const load = ++this.lands;
    this.busy = true;
    this.trip = undefined;
    this.covered = covered;
    this.cutouts.set([], true);
    this.names.set([]);
    this.routes.show([]);
    this.routes.follow(undefined);
    this.standard.put(undefined, true);
    this.wake();
    const biggest = Math.min(this.renderer.capabilities.maxTextureSize, isSmall() ? 4096 : 8192);
    let image: Texture | undefined;
    let ground: Ground | undefined;
    try {
      if (land?.inPieces && covered) {
        ground = new Ground(this.renderer, covered.clear.mesh, this.images.piece(land.id), biggest);
        image = ground.texture;
        await ground.show(covered.clear);
      } else {
        image = land && (await this.images.map(land.image, biggest));
      }
      await this.prepared;
    } catch (problem) {
      ground?.dispose();
      if (load === this.lands) {
        this.land = undefined;
      }
      throw problem;
    }
    if (load !== this.lands) {
      image?.dispose();
      return;
    }
    this.sheet.change({ image, done: () => this.arrive(ground) }, this.still);
    this.wake();
  }

  private arrive(ground?: Ground): void {
    const measures = this.land ? measuresOf(this.land) : EMPTY;
    this.ground = ground;
    this.eye.measure(measures);
    this.sheet.lay(measures);
    this.room?.arrange(this.sheet.half.x, this.sheet.half.y);
    this.busy = false;
    this.veil.cover(this.covered, true);
    this.setPlaces(this.stands, this.regions);
    this.setRoads(this.roads);
    this.setBanner(this.banner);
    void this.cover(this.covered).catch(() => undefined);
  }

  /** What is known of the map is different. The new pieces of the image have to be here before anybody sees them. */
  async cover(covered: Cover | undefined): Promise<void> {
    this.covered = covered;
    if (this.busy) {
      return;
    }
    const cover = ++this.covers;
    if (this.ground && covered) {
      await this.ground.show(covered.clear);
    }
    if (cover === this.covers && !this.busy) {
      const { trip } = this;
      this.veil.cover(covered, this.still, trip && ((x, y) => this.whenNear(trip, x, y)));
      this.wake();
    }
  }

  /** In how many seconds the group will be near a place. They uncover the lands as they go. */
  private whenNear({ line, fars, long, lasts, time }: Trip, x: number, y: number): number {
    let nearest = Infinity;
    let gone = 0;
    for (let i = 0; i < line.length; i++) {
      const far = Math.hypot(line[i].x - x, line[i].y - y);
      if (far < nearest) {
        [nearest, gone] = [far, fars[i] / long];
      }
    }
    // They begin slowly and end slowly, so this is their way the other way round.
    const when = 0.5 - Math.sin(Math.asin(1 - 2 * gone) / 3);
    return Math.max(0, when * lasts - time - AHEAD);
  }

  setPlaces(stands: readonly Stand[], regions: readonly Region[]): void {
    Object.assign(this, { stands, regions });
    if (this.busy) {
      return;
    }
    const { trip } = this;
    // The ones that they find on their way appear when they get there.
    const waits = ({ x, z }: Stand) => {
      const { x: px, y: py } = this.eye.toPlace({ x, z });
      return trip ? this.whenNear(trip, px, py) : 0;
    };
    this.cutouts.set(stands, this.still, waits);
    this.names.set(regions);
    this.wake();
  }

  setRoads(roads: readonly Road[]): void {
    this.roads = roads;
    if (!this.busy) {
      this.routes.show(roads);
      this.wake();
    }
  }

  /** The one that is open, and the one under the mouse. Both of them can be a place or a road. */
  highlight(chosen?: string, lit?: string): void {
    this.cutouts.light(chosen, lit);
    this.names.light(lit ?? chosen);
    this.routes.light(this.roads.findIndex(({ id }) => id === lit || id === chosen));
    this.wake();
  }

  /** A road that is being drawn, or by where one would go. */
  sketch(line?: readonly Place[]): void {
    this.routes.sketch(line);
    this.wake();
  }

  /** Where the group is. While it is on its way, that is where it is going to be. */
  setBanner(place: Place | undefined, atAPlace = this.isAtAPlace): void {
    this.banner = place;
    this.isAtAPlace = atAPlace;
    if (!this.busy && !this.trip) {
      this.standard.aside = atAPlace;
      this.standard.put(place && this.eye.toWorld(place), this.still);
      this.wake();
    }
  }

  /** The group goes along a way, and whoever is looking goes with it. */
  travel(line: readonly Place[]): void {
    const { square } = this.land ? measuresOf(this.land) : EMPTY;
    const long = lengthOf(line);
    if (this.busy || this.still || long < 1) {
      return;
    }
    const lasts = clamp(long / square / PACE, SHORTEST, LONGEST);
    const fars = line.map((_, i) => lengthOf(line.slice(0, i + 1)));
    this.trip = { line, fars, long, lasts, time: 0 };
    this.routes.follow(line);
    const [xs, ys] = [line.map(({ x }) => x), line.map(({ y }) => y)];
    const middle = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
    const wide = (Math.max(...xs) - Math.min(...xs)) / square;
    const high = (Math.max(...ys) - Math.min(...ys)) / square;
    this.eye.fly(middle, Math.max(6, high * 1.7, wide));
    this.wake();
  }

  /** While somebody has it in the hand. Without a place, it goes back to where it was. */
  carryBanner(place?: Place): void {
    this.standard.aside = !place && this.isAtAPlace;
    const there = place ?? this.banner;
    this.standard.put(there && this.eye.toWorld(there), true);
    this.wake();
  }

  isOnTheBanner(at: Place): boolean {
    const box = this.banner && !this.trip ? this.standard.box : undefined;
    if (!box) {
      return false;
    }
    const foot = this.eye.over(this.eye.toPlace(box));
    const [reach, high] = [box.width, box.height].map(
      (long) => long * this.eye.scaleAt(this.eye.toPlace(box)),
    );
    return (
      at.x > foot.x - 8 && at.x < foot.x + reach + 6 && at.y < foot.y + 6 && at.y > foot.y - high
    );
  }

  // What is where

  /** The region whose name is under a place of the screen. */
  regionAt(at: Place): string | undefined {
    const { x, z } = this.eye.toWorld(this.eye.placeAt(at));
    return this.names.at(x, z);
  }

  /** The road that is under a place of the screen, or near enough. */
  roadAt(at: Place, reach: number): string | undefined {
    const place = this.eye.placeAt(at);
    const near = (reach / Math.max(1, this.eye.scaleAt(place))) * measuresOf(this.land!).square;
    let best: { id: string; far: number } | undefined;
    for (const { id, line } of this.roads) {
      for (let i = 1; i < line.length; i++) {
        const far = awayFrom(line[i - 1], line[i], place);
        if (far < near && far < (best?.far ?? Infinity)) {
          best = { id, far };
        }
      }
    }
    return best?.id;
  }

  /** Whether it is already on the map. The ones that they are going to find still are not. */
  hasAppeared(id: string): boolean {
    return this.cutouts.hasAppeared(id);
  }

  /** Where a place is seen on the screen: its foot, and how big its drawing is there. */
  boxOf(place: Place, size: number): { x: number; y: number; width: number; height: number } {
    const { width, height } = this.cutouts.sizeOf(size);
    const { x, y } = this.eye.over(place);
    const scale = this.eye.scaleAt(place);
    const up = y - this.eye.over(place, height).y;
    return { x, y, width: width * scale, height: mix(height * scale, up, ease(this.standing)) };
  }

  // The pictures

  wake(): void {
    if (!this.frame && this.ready) {
      this.last = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.lands++;
    const { sheet, veil, haze, cutouts, names, routes, standard, room } = this;
    for (const each of [sheet, veil, haze, cutouts, names, routes, standard, room]) {
      each?.dispose();
    }
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** The table is only made for whoever wants to see it. */
  private furnish(): void {
    if (!this.room) {
      this.room = new Room(this.mood, wood(this.renderer));
      this.room.arrange(this.sheet.half.x, this.sheet.half.y);
      this.scene.add(this.room.group);
      this.scene.environment = reflections(this.renderer);
      this.prepare();
    }
  }

  /** The graphics card makes its programs apart, so that the page does not stop meanwhile. */
  private prepare(): void {
    this.renderer.shadowMap.enabled = !!this.room;
    this.ready = false;
    const hidden = [this.standard.mesh, ...this.routes.group.children].filter((it) => !it.visible);
    hidden.forEach((each) => (each.visible = true));
    const work = Promise.all([
      this.renderer.compileAsync(this.scene, this.eye.camera),
      this.cutouts.painted,
    ]).then(() => {
      if (work === this.prepared) {
        this.ready = true;
        this.wake();
      }
    });
    hidden.forEach((each) => (each.visible = false));
    this.prepared = work;
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (document.hidden) {
      document.addEventListener('visibilitychange', () => this.wake(), { once: true });
      return;
    }
    if (this.calm && this.last && now - this.last < CALM) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    const took = this.last ? now - this.last : 0;
    this.last = now;
    if (took && !this.calm && !this.sheet.changing && this.effort.took(took)) {
      this.sharpen();
    }
    const moving = this.advance(took ? Math.min(took / 1000, 0.05) : 1 / 60);
    this.render();
    this.drawn();
    // The candle, the fog and the banner never stop, but they do not hurry either.
    this.calm = !moving;
    const breathes = this.standing > 0 || this.veil.isThere || !!this.standard.at;
    if (moving || (breathes && !this.still)) {
      this.frame = requestAnimationFrame(this.tick);
    }
  };

  private advance(seconds: number): boolean {
    const { mood, still } = this;
    mood.uniforms.clock.value = (mood.uniforms.clock.value + seconds) % 1000;
    const before = [this.night, this.standing];
    this.night = approach(this.night, this.nightfall, seconds / DUSK);
    this.standing = approach(this.standing, this.rising, seconds / RISING);
    const changing = before[0] !== this.night || before[1] !== this.standing;
    const walking = this.walk(seconds);
    const seen = this.eye.advance(still ? 1 : seconds, walking ? 2.4 : this.flight);
    const turning = this.sheet.advance(seconds, this.standing > 0.5);
    const covering = this.veil.advance(still ? 1e3 : seconds);
    const standing = ease(this.standing);
    this.haze.advance(this.sheet.half, turning ? 0 : standing);
    // Things grow less than the map when somebody comes near.
    const near = this.eye.far / this.eye.whole;
    this.names.advance(near ** 0.3);
    this.routes.wide = 0.03 * near ** 0.62;
    const grown = near ** 0.55;
    const appearing = this.cutouts.advance(seconds, standing, grown, still);
    const arriving = this.standard.advance(seconds, standing, grown, still);
    return changing || walking || seen || turning || covering || appearing || arriving;
  }

  /** How quick the eye goes. From one place to another it is slower than when somebody moves it. */
  private flight = 11;

  /** Goes to a place slowly, so that one sees where it is. */
  fly(place: Place, high: number): void {
    this.flight = this.still ? 1e3 : 3.6;
    this.eye.fly(place, high);
    this.wake();
  }

  /** What somebody does with their hands is at once. */
  look(how: (eye: Eye) => void): void {
    this.flight = 11;
    how(this.eye);
    this.wake();
  }

  private walk(seconds: number): boolean {
    const { trip, standard } = this;
    if (!trip) {
      return false;
    }
    trip.time += seconds;
    const part = Math.min(1, trip.time / trip.lasts);
    const far = ease(part) * trip.long;
    const { square } = measuresOf(this.land!);
    standard.aside = false;
    standard.put(this.eye.toWorld(along(trip.line, far)), true);
    standard.hop = part < 1 ? Math.abs(Math.sin(trip.time * 7.5)) : 0;
    const over = (trip.time - trip.lasts) / LINGERS;
    this.routes.gone(far / square, 1 - clamp(over, 0, 1));
    if (over < 1) {
      return true;
    }
    this.trip = undefined;
    this.routes.follow(undefined);
    this.setBanner(this.banner);
    return true;
  }

  private render(): void {
    const { renderer, mood } = this;
    const [night, standing] = [ease(this.night), ease(this.standing)];
    mood.uniforms.night.value = night;
    mood.uniforms.plain.value = 1 - standing;
    this.sheet.edge = 1;
    if (this.room) {
      this.room.group.visible = standing > 0;
    }
    this.sheet.mesh.receiveShadow = standing > 0;
    renderer.shadowMap.enabled = standing > 0;
    this.light.shine(night, standing, this.eye, this.sheet.half);
    renderer.render(this.scene, this.eye.camera);
  }
}

/** Where one is after going so far along a line. */
function along(line: readonly Place[], far: number): Place {
  let left = far;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const long = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= long) {
      const part = long ? left / long : 0;
      return { x: mix(a.x, b.x, part), y: mix(a.y, b.y, part) };
    }
    left -= long;
  }
  return line[line.length - 1];
}

/** Where there is no map, there could be one of the usual size. */
const EMPTY: Measures = { width: 24, height: 15, square: 1 };

const approach = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/** A tablet has less memory for the images than a PC, and a smaller screen to notice it. */
const isSmall = () => matchMedia('(pointer: coarse)').matches;
