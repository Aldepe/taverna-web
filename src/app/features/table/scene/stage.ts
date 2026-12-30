import {
  DirectionalLight,
  Group,
  HemisphereLight,
  NoToneMapping,
  Raycaster,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
} from 'three';
import { DrawingView, TokenView, WallView } from '../../../core/api/models';
import { Place } from '../../../shared/geometry/grid';
import { OpenMap } from '../table-state';
import { Effort } from './effort';
import { Eye, Margins, Measures } from './eye';
import { type Piece as BringPiece, Ground } from './ground';
import { Haze } from './haze';
import { Faces, isSameFace } from './faces';
import { TALL, Workshop } from './figure';
import { Inks } from './inks';
import { Marks } from './marks';
import { Mood } from './mood';
import { clamp, ease, mix, towards } from './motion';
import { Look, Piece } from './piece';
import { Ribbon } from './ribbon';
import { Room } from './room';
import { Sheet } from './sheet';
import { Sun } from './sun';
import { mist, parchment, reflections, wood } from './textures';
import { Torches } from './torches';
import { type Cover, Veil } from './veil';
import { type Vital, Vitals } from './vitals';
import { Walls } from './walls';

/** The images come from outside, because here nothing knows where they are. */
export interface Images {
  map: (image: string, biggest: number) => Promise<Texture>;
  /** For whoever only gets the parts of a map that they have seen. */
  piece: (map: string) => BringPiece;
  face: (image: string) => Promise<Texture>;
  /** Of the drawing of a monster, if there is one with that name. */
  outline: (drawing: string) => Promise<string | undefined>;
}

/** What cannot be seen in a token: the colour of whose it is, and how it is. */
export interface Dress {
  colour: (token: TokenView) => string;
  vital: (token: TokenView) => Vital;
}

const DUSK = 0.9;
/** How long the page takes to become the table. */
const RISING = 0.95;
/** A flame and some leaves do not need more pictures than these, and the battery notices it. */
const CALM = 1000 / 24;

/**
 * Everything that is drawn: the map with what is on it, on the page or on the table. It only draws while something
 * changes, and whoever changes something has to wake it.
 */
export class Stage {
  readonly eye = new Eye();
  /** After each picture, for the things that go over it. */
  drawn: () => void = () => undefined;

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly mood = new Mood();
  private readonly sun = new DirectionalLight('#fff', 0);
  private readonly sky = new HemisphereLight('#fff', '#d9cdb8', 0);
  private readonly sheet: Sheet;
  private readonly ribbon: Ribbon;
  private readonly faces: Faces;
  private readonly workshop: Workshop;
  private readonly marks = new Marks();
  private readonly inks: Inks;
  private readonly vitals: Vitals;
  private readonly glory: Sun;
  private readonly veil: Veil;
  private readonly haze: Haze;
  private readonly torches: Torches;
  private readonly walls = new Walls((place) => this.eye.toWorld(place));
  private readonly pieces = new Map<string, Piece>();
  private readonly table = new Group();
  private room?: Room;
  /** What there has to be on the map. While another one is on its way, it waits here. */
  private tokens: ReadonlyMap<string, TokenView> = new Map();
  private dress: Dress = { colour: () => '#000', vital: () => ({ colour: '#000', seals: [] }) };
  private drawings: ReadonlyMap<string, DrawingView> = new Map();
  private built: ReadonlyMap<string, WallView> = new Map();
  private covered?: Cover;
  private covers = 0;
  /** The image of the map, when it comes in pieces. */
  private ground?: Ground;
  private hands: ReadonlyMap<string, Place & { colour: string }> = new Map();
  private busy = false;
  /** The graphics card needs a while to get ready for each kind of thing. Until then, nothing is drawn. */
  private readonly samples = new Group();
  private prepared: Promise<void> = Promise.resolve();
  private ready = false;

  private map?: OpenMap;
  private maps = 0;
  private frame = 0;
  private last = 0;
  private calm = false;
  private night = 0;
  private nightfall = 0;
  private standing = 0;
  private rising = 0;
  private margins: Record<'page' | 'table', Margins> = { page: NO_MARGINS, table: NO_MARGINS };
  /** The ones of the page as they are now, on their way to where they have to be. */
  private readonly edge: Margins = { ...NO_MARGINS };
  private size = { width: 1, height: 1 };
  private readonly ray = new Raycaster();
  private readonly effort = new Effort();

  constructor(
    canvas: HTMLCanvasElement,
    private readonly images: Images,
    /** For whoever asked their device for less movement. */
    private readonly still: boolean,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = NoToneMapping;
    // Looking for mistakes in the programs takes longer than making them. The tests of the scene would notice.
    this.renderer.debug.checkShaderErrors = false;
    this.renderer.shadowMap.type = VSMShadowMap;
    this.renderer.setClearColor(0, 0);
    const size = new Vector2(1, 1);
    this.veil = new Veil(mist(this.renderer), size);
    this.sheet = new Sheet(this.mood, parchment(this.renderer), size, this.veil);
    this.haze = new Haze(this.veil, this.mood);
    this.torches = new Torches(this.mood);
    this.ribbon = new Ribbon(this.mood);
    this.faces = new Faces(images.face, images.outline);
    this.workshop = new Workshop(this.mood);
    this.inks = new Inks(this.mood, (place) => this.eye.toWorld(place));
    this.vitals = new Vitals(this.mood);
    this.glory = new Sun(this.mood);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.blurSamples = 14;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.01;
    this.scene.add(
      ...[this.sun, this.sun.target, this.sky, this.table],
      ...[this.sheet.mesh, this.ribbon.mesh, this.inks.group, this.marks.group],
      ...[this.glory.mesh, this.vitals.mesh, this.haze.group, this.torches.group, this.walls.group],
    );
    this.eye.measure(EMPTY);
    this.prepare();
  }

  /** From 0, the page, to 1, the table. */
  get amountStanding(): number {
    return ease(this.standing);
  }

  /** The margins are what other things take up around the map, which is not the same on the page and on the table. */
  resize(width: number, height: number, margins: Record<'page' | 'table', Margins>): void {
    if (width !== this.size.width || height !== this.size.height || this.still) {
      Object.assign(this.edge, margins.page);
    }
    this.size = { width, height };
    this.margins = margins;
    this.sharpen();
    this.eye.resize(width, height, this.around);
    this.wake();
  }

  private sharpen(): void {
    const { width, height } = this.size;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.effort.sharpest));
    this.renderer.setSize(width, height, false);
  }

  private get around(): Margins {
    return this.margins[this.rising ? 'table' : 'page'];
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
    this.eye.lean(standing, this.around, atOnce || this.still);
    this.wake();
  }

  /** Another map takes the place of the one that was there, as soon as its image arrives. */
  async open(map: OpenMap | undefined, covered?: Cover): Promise<void> {
    const before = this.map;
    this.map = map;
    if (map && before?.id === map.id && before.inPieces === map.inPieces) {
      if (!this.busy) {
        this.ribbon.write(map.name, this.sheet.half);
        if (map.grid !== before.grid) {
          this.regrid(map);
        }
      }
      return;
    }
    // What was on the old one does not go to the new one.
    const load = ++this.maps;
    this.busy = true;
    this.pieces.forEach((piece) => piece.leave());
    this.inks.clear((place) => this.eye.toWorld(place));
    this.walls.show(new Map());
    this.covered = covered;
    this.wake();
    const biggest = Math.min(this.renderer.capabilities.maxTextureSize, isSmall() ? 4096 : 8192);
    let image: Texture | undefined;
    let ground: Ground | undefined;
    try {
      if (map?.inPieces && covered) {
        const { mesh } = covered.clear;
        ground = new Ground(this.renderer, mesh, this.images.piece(map.id), biggest);
        image = ground.texture;
        await ground.show(covered.clear.with(covered.dim));
      } else {
        image = map && (await this.images.map(map.image, biggest));
      }
      await this.prepared;
    } catch (problem) {
      ground?.dispose();
      if (load === this.maps) {
        this.map = undefined;
      }
      throw problem;
    }
    if (load !== this.maps) {
      image?.dispose();
      return;
    }
    this.sheet.change({ image, done: () => this.arrive(ground) }, this.still);
    this.wake();
  }

  /** What covers the map is different. The new pieces of the image have to be here before anybody sees them. */
  async cover(covered: Cover | undefined): Promise<void> {
    this.covered = covered;
    if (this.busy) {
      return;
    }
    const cover = ++this.covers;
    if (this.ground && covered) {
      await this.ground.show(covered.clear.with(covered.dim));
    }
    if (cover === this.covers && !this.busy) {
      this.veil.cover(covered, this.still);
      // The DM sees in a different way the ones that are under it.
      this.setTokens(this.tokens, this.dress);
      this.wake();
    }
  }

  setWalls(walls: ReadonlyMap<string, WallView>): void {
    this.built = walls;
    if (!this.busy) {
      this.walls.show(walls);
      this.wake();
    }
  }

  /** The walls that are being made, and the one that would be taken away. */
  sketchWalls(...walls: Parameters<Walls['sketch']>): void {
    this.walls.sketch(...walls);
    this.wake();
  }

  markWall(id?: string): void {
    this.walls.mark(id);
    this.wake();
  }

  /** The new map is there. Its grid may have changed while the image was on its way. */
  private arrive(ground?: Ground): void {
    const { map } = this;
    this.ground = ground;
    this.eye.measure(map ? measuresOf(map) : EMPTY);
    this.busy = false;
    if (map) {
      this.sheet.lay(measuresOf(map), map.grid);
      this.ribbon.write(map.name, this.sheet.half);
    }
    this.settle();
    this.setHands(this.hands);
    this.setWalls(this.built);
    this.veil.cover(this.covered, true);
    // It can have changed while the image was on its way.
    void this.cover(this.covered).catch(() => undefined);
  }

  /** The tokens as they are now. The ones that were not there appear, and the ones that are missing go. */
  setTokens(tokens: ReadonlyMap<string, TokenView>, dress: Dress): void {
    Object.assign(this, { tokens, dress });
    if (this.busy) {
      return;
    }
    for (const [id, piece] of this.pieces) {
      if (!tokens.has(id) && !piece.leaving) {
        piece.leave();
      }
    }
    for (const [id, token] of tokens) {
      const look = this.look(token, dress.colour(token));
      const { creature } = token;
      const face = this.faces.of(creature, (arrived) => {
        const now = this.tokens.get(id);
        if (now && isSameFace(now.creature, creature)) {
          this.pieces.get(id)?.setFace(arrived);
          this.wake();
        }
      });
      const piece = this.pieces.get(id);
      if (piece && !piece.leaving) {
        piece.update(look, face);
      } else {
        piece?.dispose();
        this.addPiece(new Piece(look, face, this.mood, this.workshop, this.steps));
      }
    }
    this.vitals.set(new Map([...tokens].map(([id, token]) => [id, dress.vital(token)])));
    this.torches.set(new Map([...tokens].map(([id, { creature }]) => [id, creature.light])));
    this.wake();
  }

  /** Which ones are in somebody's hand, where, and in which colour. */
  setHands(hands: ReadonlyMap<string, Place & { colour: string }>): void {
    this.hands = hands;
    if (this.busy) {
      return;
    }
    for (const [id, piece] of this.pieces) {
      const hand = hands.get(id);
      piece.hold(hand && { ...this.eye.toWorld(hand), colour: hand.colour });
    }
    this.wake();
  }

  setDrawings(
    drawings: ReadonlyMap<string, DrawingView>,
    atOnce: (id: string) => boolean = () => false,
  ): void {
    this.drawings = drawings;
    if (!this.busy) {
      this.inks.show(drawings, atOnce);
      this.wake();
    }
  }

  sketch(drawing?: DrawingView): void {
    this.inks.sketch(drawing);
    this.wake();
  }

  measure(from?: Place, to?: Place): void {
    this.inks.measure(from, to);
    this.wake();
  }

  /** The drawing that would be erased. */
  mark(id?: string): void {
    this.inks.mark(id);
    this.wake();
  }

  choose(chosen: { has: (id: string) => boolean }): void {
    for (const piece of this.pieces.values()) {
      piece.chosen = chosen.has(piece.id);
    }
    this.wake();
  }

  /** Whose turn it is. */
  play(id?: string): void {
    this.glory.shine(id);
    this.wake();
  }

  /** Somebody has been hit, or has got better. */
  strike(id: string, better: boolean): void {
    const piece = this.pieces.get(id);
    if (piece && !this.busy) {
      const { x, z } = piece.position;
      if (better) {
        this.marks.bless(x, z, piece.size * 0.55);
      } else {
        piece.shake();
        this.marks.splash(x, z, piece.size * 0.5);
      }
      this.wake();
    }
  }

  point(place: Place, colour: string): void {
    const { x, z } = this.eye.toWorld(place);
    this.marks.point(x, z, colour);
    this.wake();
  }

  /** The token that is under a place of the screen, the one on top if there are several. */
  tokenAt(at: Place): string | undefined {
    const pieces = [...this.pieces.values()].filter((piece) => !piece.leaving);
    if (this.standing > 0.5) {
      const { width, height } = this.size;
      const point = new Vector2((at.x / width) * 2 - 1, 1 - (at.y / height) * 2);
      this.ray.setFromCamera(point, this.eye.camera);
      const owners = new Map(pieces.flatMap((piece) => piece.solid.map((mesh) => [mesh, piece])));
      const [hit] = this.ray.intersectObjects([...owners.keys()], false);
      return hit && owners.get(hit.object as Piece['solid'][number])?.id;
    }
    const { x, z } = this.eye.toWorld(this.eye.placeAt(at));
    return pieces.sort((a, b) => a.size - b.size).find((piece) => piece.touches(x, z))?.id;
  }

  /** Where a token is seen now, on the screen, and how big it is there. */
  placeOf(id: string): (Place & { size: number }) | undefined {
    const piece = this.pieces.get(id);
    if (!piece || !this.map || piece.leaving) {
      return undefined;
    }
    const { x, z, height } = piece.position;
    const { width, height: high, grid } = this.map;
    const place = { x: x * grid.size + width / 2, y: z * grid.size + high / 2 };
    const tall = TALL * piece.size * (piece.fallen ? 0.3 : 1);
    const at = this.eye.over(place, (height + tall) * this.standing);
    return { ...at, size: this.eye.scaleAt(place) * piece.size };
  }

  wake(): void {
    if (!this.frame && this.ready) {
      this.last = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.maps++;
    this.pieces.forEach((piece) => piece.dispose());
    const { sheet, ribbon, inks, marks, faces, workshop, room, vitals, glory } = this;
    const { veil, haze, torches, walls } = this;
    for (const each of [sheet, ribbon, inks, marks, faces, workshop, room, vitals, glory]) {
      each?.dispose();
    }
    for (const each of [veil, haze, torches, walls]) {
      each.dispose();
    }
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private readonly steps = {
    landed: (x: number, z: number, radius: number) => this.marks.dust(x, z, radius),
    walked: (from: Vector2, to: Vector2, colour: string) => {
      // On the table one sees it hop.
      if (!this.still && this.standing < 0.5) {
        this.marks.walk(from, to, colour);
      }
    },
  };

  private look(token: TokenView, colour: string): Look {
    const { id, creature, rotation } = token;
    const { name, image, size, fallen } = creature;
    const { covered } = this;
    const isCovered = !!covered?.through && !creature.owner && !covered.clear.has(token.x, token.y);
    const hidden = token.hidden || isCovered;
    return {
      ...{ id, name, image, size, rotation, hidden, fallen, colour },
      ...this.eye.toWorld(token),
    };
  }

  private addPiece(piece: Piece): void {
    if (!this.still) {
      piece.appear(this.sheet.reaches(piece.position.x));
    }
    this.pieces.set(piece.id, piece);
    this.table.add(piece.group);
  }

  /** The grid has changed, so everything is somewhere else, although nothing has moved. */
  private regrid(map: OpenMap): void {
    this.sheet.lay(measuresOf(map), map.grid);
    this.eye.rescale(measuresOf(map));
    this.ribbon.write(map.name, this.sheet.half);
    this.settle();
  }

  private settle(): void {
    const { x, y } = this.sheet.half;
    this.room?.arrange(x, y);
    this.inks.clear((place) => this.eye.toWorld(place));
    this.inks.show(this.drawings, () => true);
    this.walls.settle();
    for (const [id, piece] of this.pieces) {
      const token = this.tokens.get(id);
      if (token) {
        piece.place(this.eye.toWorld(token));
      }
    }
  }

  /** The table is only made for whoever wants to see it. */
  private furnish(): void {
    if (!this.room) {
      this.room = new Room(this.mood, wood(this.renderer));
      const { x, y } = this.sheet.half;
      this.room.arrange(x, y);
      this.scene.add(this.room.group);
      this.scene.environment = reflections(this.renderer);
      this.prepare();
    }
  }

  /**
   * The graphics card makes its programs apart, so that the page does not stop meanwhile. There has to be something of
   * each kind, although it is never seen: when the last one that uses a program goes, the program goes with it.
   */
  private prepare(): void {
    const { inks, marks, mood, workshop, steps } = this;
    if (!this.samples.children.length) {
      this.samples.visible = false;
      this.samples.add(inks.samples(), marks.samples());
      this.scene.add(this.samples);
    }
    for (const [hidden, fallen] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ]) {
      const letter = this.faces.of({ name: ' ' }, () => undefined);
      const piece = new Piece({ ...SAMPLE, hidden, fallen }, letter, mood, workshop, steps);
      if (this.room) {
        piece.advance({ seconds: 0, standing: 1, floating: false, still: true, shadows: true });
      }
      this.samples.add(piece.group);
      if (piece.shade) {
        this.samples.add(piece.shade);
      }
    }
    // The ones with shadows are not the same as the ones without them.
    this.renderer.shadowMap.enabled = !!this.room;
    this.ready = false;
    const work = this.renderer.compileAsync(this.scene, this.eye.camera).then(() => {
      if (work === this.prepared) {
        this.ready = true;
        this.wake();
      }
    });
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
    // Two pictures in a row in which things move. With a new map there are other things that take their time.
    if (took && !this.calm && !this.sheet.changing && this.effort.took(took)) {
      this.sharpen();
    }
    const moving = this.advance(took ? Math.min(took / 1000, 0.05) : 1 / 60);
    this.render();
    this.drawn();
    // The candle, the leaves and the fog never stop, but they do not hurry either.
    this.calm = !moving;
    if (moving || ((this.standing > 0 || this.veil.isThere) && !this.still)) {
      this.frame = requestAnimationFrame(this.tick);
    }
  };

  private advance(seconds: number): boolean {
    const { mood, still, effort } = this;
    mood.uniforms.clock.value = (mood.uniforms.clock.value + seconds) % 1000;
    const before = [this.night, this.standing];
    this.night = approach(this.night, this.nightfall, seconds / DUSK);
    this.standing = approach(this.standing, this.rising, seconds / RISING);
    const changing = before[0] !== this.night || before[1] !== this.standing;
    const seen = this.eye.advance(still ? 1 : seconds);
    const framing = this.reframe(seconds);
    const turning = this.sheet.advance(seconds, this.standing > 0.5);
    const { standing } = this;
    const floating = this.sheet.changing && standing > 0.5;
    const moment = { seconds, standing, floating, still, shadows: effort.shadows };
    let moving = false;
    for (const [id, piece] of this.pieces) {
      moving = piece.advance(moment) || moving;
      if (piece.shade && !piece.shade.parent) {
        this.table.add(piece.shade);
      }
      if (piece.gone) {
        this.table.remove(piece.group);
        if (piece.shade) {
          this.table.remove(piece.shade);
        }
        piece.dispose();
        this.pieces.delete(id);
      }
    }
    const drawing = this.inks.advance(seconds, still);
    const marking = this.marks.advance(seconds);
    const shining = this.glory.advance(this.pieces, seconds, still);
    const { pixel } = this.eye;
    const pace = still ? 1e3 : seconds;
    const draining = this.vitals.advance(this.pieces, pace, ease(standing), pixel);
    const lighting = this.torches.advance(this.pieces, seconds, still);
    const covering = this.veil.advance(pace);
    // While the parchment is rolled up, the fog would be in the air.
    this.haze.advance(this.sheet.half, turning ? 0 : ease(standing));
    this.walls.standing = ease(standing);
    const busy = drawing || marking || shining || draining || lighting || covering;
    return changing || seen || framing || turning || moving || busy;
  }

  /** The frame of the page goes softly to its place, and the map with it. */
  private reframe(seconds: number): boolean {
    const { edge, margins } = this;
    let left = 0;
    for (const side of Object.keys(edge) as (keyof Margins)[]) {
      const gap = margins.page[side] - edge[side];
      edge[side] =
        Math.abs(gap) < 0.3 ? margins.page[side] : edge[side] + gap * towards(7, seconds);
      left = Math.max(left, Math.abs(gap));
    }
    return left > 0;
  }

  private render(): void {
    const { renderer, mood, sun, sky } = this;
    const [night, standing] = [ease(this.night), ease(this.standing)];
    mood.uniforms.night.value = night;
    mood.uniforms.plain.value = 1 - standing;
    this.sheet.edge = standing;
    if (this.room) {
      this.room.group.visible = standing > 0;
    }
    this.sheet.mesh.receiveShadow = standing > 0;
    this.ribbon.mesh.visible = standing > 0 && this.sheet.mesh.visible;
    this.ribbon.fade = standing;
    renderer.shadowMap.enabled = standing > 0;
    sun.intensity = mix(2.5, 1.75, night) * Math.max(standing, 0.001);
    sky.intensity = mix(0.95, 1.35, night);
    this.scene.environmentIntensity = mix(0.75, 0.5, night);
    if (standing > 0) {
      this.lightFrom(night);
    }
    // On the page, what is out of the frame is not seen, so it is not painted.
    const { left, right, top, bottom } = this.edge;
    const { width, height } = this.size;
    const out = 1 - standing;
    const [x, y] = [left * out, bottom * out];
    renderer.setScissor(x, y, width - x - right * out, height - y - top * out);
    renderer.setScissorTest(true);
    renderer.render(this.scene, this.eye.camera);
  }

  /** The shadows are only kept around what is seen, so that they are sharp from near. */
  private lightFrom(night: number): void {
    const { sun, eye } = this;
    const reach = Math.min(26, eye.far * 0.52);
    const { x, y } = this.sheet.half;
    sun.target.position.set(clamp(eye.target.x, -x, x), 0, clamp(eye.target.z, -y, y));
    const way = new Vector3(mix(-7, 6, night), 9, 9).normalize();
    sun.position.copy(sun.target.position).addScaledVector(way, 40);
    sun.shadow.radius = mix(3.2, 6, night) * clamp(20 / eye.far, 0.7, 2.4);
    Object.assign(sun.shadow.camera, {
      ...{ left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 80 },
    });
    sun.shadow.camera.updateProjectionMatrix();
  }
}

/** Where there is no map, there could be one of the usual size. */
const EMPTY: Measures = { width: 24, height: 15, square: 1 };

const SAMPLE: Look = {
  ...{ id: '', name: ' ', x: 0, z: 0, size: 1, rotation: 0, colour: '#000' },
  ...{ hidden: false, fallen: false },
};

const NO_MARGINS: Margins = { left: 0, right: 0, top: 0, bottom: 0 };

const measuresOf = ({ width, height, grid }: OpenMap): Measures => ({
  ...{ width, height, square: grid.size },
});

const approach = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/** A tablet has less memory for the images than a PC, and a smaller screen to notice it. */
const isSmall = () => matchMedia('(pointer: coarse)').matches;
