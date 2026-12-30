import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import { EmblemView } from '../../../core/api/models';
import { armsOf } from '../../../shared/codex/arms';
import { familyOf, initialOf } from '../../../shared/codex/pick';
import { ENAMELS } from '../../../shared/medal/enamels';

const SIZE = 256;
/** The drawings are on a square of 512, and they leave some room around them. */
const DRAWN = 512;
const ROOM = 92;

/** What somebody can have on their token: an image, the drawing of a monster or, without any of them, their letter. */
export interface Faced {
  name: string;
  image?: string;
  emblem?: EmblemView;
}

/** Whether two of them look the same. */
export const isSameFace = (one: Faced, other: Faced): boolean => keyOf(one) === keyOf(other);

function keyOf({ name, image, emblem }: Faced): string {
  if (image) {
    return image;
  }
  // Several goblins are of the same family, so the number at the end does not count.
  return emblem ? `drawing ${emblem.drawing} ${emblem.enamel}` : `letter ${familyOf(name)}`;
}

/** The pictures of the tokens. Each one is loaded or painted once, however many tokens have it. */
export class Faces {
  private readonly ready = new Map<string, Texture>();
  private readonly loading = new Map<string, Promise<Texture>>();

  constructor(
    private readonly load: (image: string) => Promise<Texture>,
    private readonly outline: (drawing: string) => Promise<string | undefined>,
  ) {}

  /** The one of a token. Until its image or its drawing arrives, or if it does not, it has its letter. */
  of(it: Faced, arrived: (face: Texture) => void): Texture {
    const loaded = this.ready.get(keyOf(it));
    if (loaded) {
      return loaded;
    }
    if (it.image || it.emblem) {
      this.fetch(it).then(arrived, () => undefined);
    }
    return this.letter(it.name);
  }

  dispose(): void {
    this.ready.forEach((texture) => texture.dispose());
    this.ready.clear();
  }

  private fetch(it: Faced): Promise<Texture> {
    const key = keyOf(it);
    const again = this.loading.get(key);
    if (again) {
      return again;
    }
    const face = (it.image ? this.load(it.image) : this.draw(it.emblem!)).then((texture) => {
      this.ready.set(key, texture);
      return texture;
    });
    this.loading.set(key, face);
    return face;
  }

  /** The same medal as in the bestiary: gold over an enamel. */
  private async draw({ drawing, enamel }: EmblemView): Promise<Texture> {
    const outline = await this.outline(drawing);
    if (!outline) {
      throw new Error(`There is no drawing called ${drawing}`);
    }
    const pen = this.pen(DRAWN);
    pen.fillStyle = ENAMELS[enamel];
    pen.fillRect(0, 0, DRAWN, DRAWN);
    const light = pen.createRadialGradient(184, 133, 0, 184, 133, 330);
    light.addColorStop(0, '#ffffff66');
    light.addColorStop(0.75, '#ffffff00');
    const edge = pen.createRadialGradient(256, 256, 180, 256, 256, 262);
    edge.addColorStop(0, '#00000000');
    edge.addColorStop(1, '#00000088');
    for (const shade of [light, edge]) {
      pen.fillStyle = shade;
      pen.fillRect(0, 0, DRAWN, DRAWN);
    }
    const gold = pen.createLinearGradient(0, 0, DRAWN, DRAWN);
    gold.addColorStop(0, '#f9e39a');
    gold.addColorStop(0.45, '#dba634');
    gold.addColorStop(0.6, '#f4d377');
    gold.addColorStop(1, '#b57d1c');
    pen.translate(ROOM, ROOM);
    pen.scale(1 - (2 * ROOM) / DRAWN, 1 - (2 * ROOM) / DRAWN);
    const path = new Path2D(outline);
    pen.lineWidth = 26;
    pen.lineJoin = 'round';
    pen.strokeStyle = '#1f1206';
    pen.stroke(path);
    pen.fillStyle = gold;
    pen.fill(path);
    return this.textureOf(pen);
  }

  private letter(name: string): Texture {
    const key = keyOf({ name });
    const before = this.ready.get(key);
    if (before) {
      return before;
    }
    const { colour, metal, shape } = armsOf(familyOf(name));
    const pen = this.pen(100);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 100, 100);
    pen.save();
    pen.translate(1.6, -8);
    pen.scale(1.1, 1.1);
    pen.fillStyle = metal;
    pen.fill(new Path2D(shape));
    pen.restore();
    pen.beginPath();
    pen.arc(50, 50, 27, 0, 7);
    pen.fillStyle = '#fffdf5';
    pen.fill();
    pen.lineWidth = 2.6;
    pen.strokeStyle = '#1f1a14';
    pen.stroke();
    pen.font = "800 41px 'Texturina Variable', serif";
    pen.textAlign = 'center';
    pen.fillStyle = '#1f1a14';
    pen.fillText(initialOf(name), 50, 64.5);
    const texture = this.textureOf(pen);
    this.ready.set(key, texture);
    return texture;
  }

  /** To draw on a square that has so many units on each side. */
  private pen(units: number): CanvasRenderingContext2D {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const pen = canvas.getContext('2d')!;
    pen.scale(SIZE / units, SIZE / units);
    return pen;
  }

  private textureOf({ canvas }: CanvasRenderingContext2D): Texture {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }
}
