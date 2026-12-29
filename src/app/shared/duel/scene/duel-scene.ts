import {
  type BufferGeometry,
  LinearSRGBColorSpace,
  type Material,
  Mesh,
  NoToneMapping,
  type Object3D,
  Vector4,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { backdrop, brightness } from './backdrop';
import { fraction, smooth } from './curves';
import { Dragon } from './dragon';
import { Effects } from './effects';
import { figurePaint, ink, shade, type Skin } from './figure-paint';
import { Hangings } from './hangings';
import { Horse, SPEED, STRIDE } from './horse';
import { Knight } from './knight';
import { ground, water } from './land';
import { Light } from './light';
import { flowers, grass, ROUND } from './meadow';
import { noisePicture } from './noise';
import { Passes } from './passes';
import { Puppet } from './puppet';
import { DUEL, type Moment, momentAt, STRIKE } from './story';

export interface Models {
  horse: Object3D;
  knight: Object3D;
  dragon: Object3D;
}

export async function loadModels(files: Record<keyof Models, string>): Promise<Models> {
  const loader = new GLTFLoader();
  const load = async (name: keyof Models) => (await loader.loadAsync(files[name])).scene;
  const [horse, knight, dragon] = await Promise.all([
    load('horse'),
    load('knight'),
    load('dragon'),
  ]);
  return { horse, knight, dragon };
}

const DRAGON_SIZE = 1.25;
const BLADES = 26_000;
const FLOWERS = 1_500;

/** The whole duel. Somebody else says how much time goes by and when to draw it. */
export class DuelScene {
  private readonly renderer: WebGLRenderer;
  private readonly passes: Passes;
  private readonly light = new Light();
  private readonly horse: Horse;
  private readonly knight: Knight;
  private readonly dragon: Dragon;
  private readonly hangings: Hangings;
  private readonly effects: Effects;
  private readonly bright = { value: brightness(0) };
  private readonly gust = { value: new Vector4(0, 0, 1, 0) };
  private time = 0;
  /** How far the horse has run, and how far the duel has gone. */
  private way = 0;
  private story = 0;

  constructor(canvas: HTMLCanvasElement, models: Models) {
    const { light, bright, gust } = this;
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    // The last pass takes care of the colours.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.toneMapping = NoToneMapping;
    light.uniforms.noise.value = noisePicture();
    this.passes = new Passes(this.renderer, light);
    this.horse = new Horse(new Puppet(models.horse));
    this.knight = new Knight(new Puppet(models.knight), this.horse.puppet.joint('back'));
    this.dragon = new Dragon(new Puppet(models.dragon), DRAGON_SIZE);
    this.hangings = new Hangings(light, this.horse, this.knight);
    this.effects = new Effects(light, this.horse, this.knight, this.dragon);

    const {
      scene,
      mirrored,
      shade: shadows,
      water: height,
      reflection,
      toReflection,
    } = this.passes;
    const { glow, ember, swell, body } = this.dragon;
    this.dress(this.horse.puppet, [{}]);
    this.dress(this.knight.puppet, [{}]);
    this.dress(
      this.dragon.puppet,
      [
        { scales: true, glow, ember },
        { thin: 0.6, swell },
      ],
      body,
    );
    shadows.add(...this.hangings.parts.map((part) => part.shade));
    for (const each of [
      ...this.hangings.parts.map((part) => part.mesh),
      ...this.effects.parts,
      backdrop(light, bright),
    ]) {
      scene.add(each);
      mirrored.add(twin(each));
    }
    scene.add(
      ground(light, bright),
      water(light, height, { value: reflection.texture }, { value: toReflection }),
      grass(light, gust, BLADES),
      flowers(light, gust, FLOWERS),
    );
    this.hour(0);
  }

  /** Any moment between the day, 0, and the night, 1. */
  hour(night: number): void {
    this.light.hour(night);
    this.bright.value = brightness(night);
  }

  /** Goes to some moment of the duel, in seconds. */
  start(story: number): void {
    this.story = story;
  }

  /** Lets the graphics card get ready without stopping the page. */
  prepare(): Promise<void> {
    return this.passes.prepare();
  }

  resize(width: number, height: number, ratio = 1): void {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.passes.resize(Math.round(width * ratio), Math.round(height * ratio));
  }

  /** Lets some time go by. When the lance strikes, it goes slower. */
  advance(real: number): void {
    const seconds = real * momentAt(this.story).pace;
    const before = this.stride();
    this.time += seconds;
    this.story = (this.story + seconds) % DUEL;
    this.way = (this.way + SPEED * seconds) % ROUND;
    const { uniforms } = this.light;
    uniforms.time.value = this.time % 1000;
    uniforms.way.value = this.way;

    const moment = momentAt(this.story);
    this.horse.gallop(this.stride());
    this.knight.ride(moment.stance);
    this.dragon.fly(moment.flight);
    this.effects.stamp(before, this.stride());
    this.effects.burn(seconds, moment.breath, this.time);
    if (this.story >= STRIKE && this.story - seconds < STRIKE) {
      this.effects.strike();
      this.passes.flash.value = 0.32;
    }
    this.effects.move(seconds);
    this.hangings.blow(seconds, this.time);
    this.film(moment, seconds);
  }

  render(): void {
    this.passes.render();
  }

  dispose(): void {
    const { scene, mirrored, shade: shadows } = this.passes;
    for (const each of [scene, mirrored, shadows]) {
      each.traverse((one) => {
        const { geometry, material } = one as Partial<Mesh<BufferGeometry, Material>>;
        geometry?.dispose();
        material?.dispose();
      });
    }
    this.light.uniforms.noise.value?.dispose();
    this.passes.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private stride(): number {
    return fraction(this.way / (SPEED * STRIDE));
  }

  private film({ eye, target, angle, shake, breath, flight }: Moment, seconds: number): void {
    const { passes, time, gust } = this;
    const { camera } = passes;
    const tremble = (n: number) =>
      Math.sin(time * 31 + n * 2.1) * Math.sin(time * 17 + n) * 0.055 * shake;
    camera.position.set(eye.x + tremble(1), eye.y + tremble(2), eye.z);
    camera.fov = angle;
    camera.updateProjectionMatrix();
    camera.lookAt(target.x + tremble(3), target.y + tremble(4), target.z);
    // The eyes get used to the fire, so everything else looks darker.
    passes.exposure.value = 1 - 0.34 * breath;
    passes.flash.value *= Math.exp(-seconds * 14);
    const low = 1 - smooth(3, 6.5, flight.at.y);
    const push = Math.max(0, Math.sin(flight.beat * Math.PI * 2 - 0.6));
    gust.value.set(flight.at.x, flight.at.z, 1.2, low * flight.effort * (0.35 + 0.9 * push));
  }

  /** Each figure is there four times: painted, with its line of ink, in the water and as a shadow. */
  private dress(puppet: Puppet, skins: Skin[], group?: Object3D): void {
    const { light } = this;
    const { scene, mirrored, shade: shadows } = this.passes;
    puppet.meshes.forEach((mesh, i) => {
      const skin = skins[i];
      const put = (material: Material, into: Object3D) => {
        const copy = puppet.hang(mesh.geometry, material);
        if (group) {
          copy.matrixAutoUpdate = copy.matrixWorldAutoUpdate = false;
          copy.matrixWorld = group.matrixWorld;
        }
        into.add(copy);
      };
      const paint = figurePaint(light, skin);
      put(paint, scene);
      put(paint, mirrored);
      put(shade(skin), shadows);
      if (!skin.thin) {
        put(ink(light, skin), scene);
      }
    });
  }
}

/** The same thing for another scene, because an object can only be in one. */
function twin({ geometry, material, renderOrder }: Mesh): Mesh {
  const copy = new Mesh(geometry, material);
  copy.frustumCulled = false;
  copy.renderOrder = renderOrder;
  return copy;
}
