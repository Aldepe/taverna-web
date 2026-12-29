import { type Mesh, Vector3 } from 'three';
import type { Dragon } from './dragon';
import type { Ball } from './fabric';
import { type Horse, SPEED } from './horse';
import type { Knight } from './knight';
import type { Light } from './light';
import { DUST, EARTH, EMBER, FLAME, Motes, Puffs, SPARK } from './particles';

/** The air stays where it is while the horse runs, so for the horse it is wind. */
const WIND = new Vector3(-SPEED * 0.9, 0.4, 0);
/** How many flames come out each second. */
const FLAMES = 210;

const between = (least: number, most: number) => least + (most - least) * Math.random();
const anywhere = (x: number, y = x, z = x) =>
  new Vector3(between(-x, x), between(-y, y), between(-z, z));

/** What burns, what shines and what jumps from the ground. */
export class Effects {
  readonly parts: Mesh[];
  private readonly puffs: Puffs;
  private readonly motes: Motes;
  /** What the fire goes around: the shield and the knight. */
  private readonly cover: Ball[] = [
    { at: new Vector3(), radius: 0.66 },
    { at: new Vector3(), radius: 0.62 },
  ];
  /** The part of a flame that has not come out yet. */
  private owed = 0;

  constructor(
    private readonly light: Light,
    private readonly horse: Horse,
    private readonly knight: Knight,
    private readonly dragon: Dragon,
  ) {
    this.puffs = new Puffs(light, 330);
    this.motes = new Motes(light, 420);
    this.parts = [this.puffs.mesh, this.motes.mesh];
  }

  move(seconds: number): void {
    this.puffs.move(seconds, WIND, this.cover);
    this.motes.move(seconds, WIND);
  }

  /** The fire comes out of the mouth and breaks against the shield. */
  burn(seconds: number, breath: number, time: number): void {
    const { light, knight, dragon, puffs, motes, cover } = this;
    const shield = knight.boss();
    const { from, way } = dragon.breath();
    // It aims a little in front, because the wind takes it back.
    const target = shield.clone().add(new Vector3(0.55, -0.12, 0));
    way.lerp(target.sub(from).normalize(), 0.85).normalize();
    // The balls are nearer to us than the knight, so most of the fire goes behind him and he can be seen.
    cover[0].at
      .copy(shield)
      .addScaledVector(way, 0.34)
      .add(new Vector3(0, 0, 0.3));
    cover[1].at.set(0.1, 1.9, 0.35);
    for (this.owed += breath * seconds * FLAMES; this.owed > 1; this.owed--) {
      const speed = way.clone().multiplyScalar(between(12.5, 15.5)).add(anywhere(1.15));
      const at = from.clone().addScaledVector(speed, between(0, seconds));
      puffs.add({ at, speed, life: between(0.42, 0.76), size: between(0.36, 0.56), kind: FLAME });
      if (Math.random() < 0.35) {
        const wild = speed.clone().multiplyScalar(0.8).add(anywhere(3.5));
        wild.y += 1.4;
        motes.add({
          at,
          speed: wild,
          life: between(0.5, 1.4),
          size: between(0.008, 0.016),
          kind: EMBER,
        });
      }
    }
    const flicker = 0.85 + 0.15 * Math.sin(time * 47) * Math.sin(time * 29 + 1);
    light.uniforms.fire.value.copy(from).lerp(shield, 0.72).addScaledVector(way, -0.15);
    light.uniforms.fireLight.value.setRGB(64, 21, 3.6).multiplyScalar(breath * flicker);
  }

  /** The lance hits the dragon. */
  strike(): void {
    const at = this.knight.point();
    const thrust = this.knight.thrust();
    for (let i = 0; i < 90; i++) {
      const speed = new Vector3()
        .randomDirection()
        .multiplyScalar(between(2, 9))
        .addScaledVector(thrust, 1.5);
      this.motes.add({
        at,
        speed,
        life: between(0.4, 1.1),
        size: between(0.008, 0.017),
        kind: SPARK,
      });
    }
  }

  /** Every hoof that lands between two moments of the stride throws some earth and some dust. */
  stamp(before: number, now: number): void {
    for (const hoof of this.horse.landed(before, now)) {
      const at = new Vector3(hoof.at.x, 0.04, hoof.at.z);
      for (let i = 0; i < 9; i++) {
        const speed = new Vector3(between(-6, -2.5), between(1, 3.4), between(-1, 1));
        this.motes.add({ at, speed, life: 0.8, size: between(0.009, 0.025), kind: EARTH });
      }
      for (let i = 0; i < 3; i++) {
        const speed = new Vector3(between(-4, -2), between(0.5, 1), between(-0.6, 0.6));
        this.puffs.add({
          at,
          speed,
          life: between(0.7, 1.2),
          size: between(0.2, 0.34),
          kind: DUST,
        });
      }
    }
  }
}
