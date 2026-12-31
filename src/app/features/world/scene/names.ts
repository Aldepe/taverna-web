import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { type Mood } from '../../../shared/scene/mood';

/** A region: only its name, over the land. */
export interface Region {
  id: string;
  name: string;
  x: number;
  z: number;
  size: number;
  /** In degrees, as the hands of a clock go. */
  turn: number;
}

/** How high the letters are, in squares. */
const LETTERS = [0.34, 0.5, 0.78];
const FONT = 72;
const ROOM = 22;
const BETWEEN = 0.2;

/** The names of the regions, written on the map with big letters that are far from each other. */
export class Names {
  readonly group = new Group();
  private readonly plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly written = new Map<
    string,
    { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; of: Region; wide: number }
  >();
  private lit?: string;

  constructor(private readonly mood: Mood) {}

  set(regions: readonly Region[]): void {
    const now = new Map(regions.map((region) => [region.id, region]));
    for (const [id, { mesh, of }] of this.written) {
      if (now.get(id)?.name !== of.name) {
        this.group.remove(mesh);
        mesh.material.map?.dispose();
        mesh.material.dispose();
        this.written.delete(id);
      }
    }
    for (const region of regions) {
      const old = this.written.get(region.id);
      if (old) {
        old.of = region;
      } else {
        this.write(region);
      }
    }
  }

  light(id?: string): void {
    this.lit = id;
  }

  /** The one that is written there. */
  at(x: number, z: number): string | undefined {
    for (const [id, { of, wide }] of this.written) {
      const high = this.highOf(of) * 1.3;
      const angle = (of.turn * Math.PI) / 180;
      const [dx, dz] = [x - of.x, z - of.z];
      const along = dx * Math.cos(angle) + dz * Math.sin(angle);
      const across = -dx * Math.sin(angle) + dz * Math.cos(angle);
      if (Math.abs(along) < (high * wide) / 2 && Math.abs(across) < high / 2) {
        return id;
      }
    }
    return undefined;
  }

  private grown = 1;

  private highOf({ size }: Region): number {
    return LETTERS[size - 1] * this.grown;
  }

  /** They belong to the map, so they grow with it more than the places do. */
  advance(grown: number): void {
    this.grown = grown;
    for (const [id, { mesh, of, wide }] of this.written) {
      const high = this.highOf(of) * ((FONT + 2 * ROOM) / FONT);
      mesh.position.set(of.x, 0.011, of.z);
      mesh.rotation.y = (-of.turn * Math.PI) / 180;
      mesh.scale.set(high * wide, 1, high);
      mesh.material.color.set(id === this.lit ? '#d2452f' : '#ffffff');
    }
  }

  dispose(): void {
    this.set([]);
    this.plane.dispose();
  }

  private write(region: Region): void {
    const canvas = document.createElement('canvas');
    const brush = canvas.getContext('2d')!;
    const font = `700 ${FONT}px 'Texturina Variable', serif`;
    brush.font = font;
    const letters = [...region.name];
    const widths = letters.map((letter) => brush.measureText(letter).width + FONT * BETWEEN);
    canvas.width =
      Math.ceil(widths.reduce((sum, wide) => sum + wide, 0) - FONT * BETWEEN) + 2 * ROOM;
    canvas.height = FONT + 2 * ROOM;
    Object.assign(brush, { font, textBaseline: 'middle', lineJoin: 'round' });
    const each = (paint: (letter: string, x: number, y: number) => void) => {
      let x = ROOM;
      letters.forEach((letter, i) => {
        paint(letter, x, canvas.height / 2 + FONT * 0.04);
        x += widths[i];
      });
    };
    // The light around the letters is what makes them readable on a forest.
    Object.assign(brush, { strokeStyle: 'rgb(255 247 224 / 34%)', lineWidth: 16 });
    each((letter, x, y) => brush.strokeText(letter, x, y));
    Object.assign(brush, { strokeStyle: 'rgb(255 247 224 / 62%)', lineWidth: 7 });
    each((letter, x, y) => brush.strokeText(letter, x, y));
    brush.fillStyle = '#4a3320';
    each((letter, x, y) => brush.fillText(letter, x, y));
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const material = this.mood.light(
      new MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    );
    const mesh = new Mesh(this.plane, material);
    mesh.renderOrder = 1;
    this.written.set(region.id, { mesh, of: region, wide: canvas.width / canvas.height });
    this.group.add(mesh);
  }
}
