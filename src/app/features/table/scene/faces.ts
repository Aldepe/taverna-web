import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import { armsOf } from '../../../shared/codex/arms';
import { initialOf } from '../../../shared/codex/pick';

const SIZE = 256;

/** The pictures of the tokens. Each one is loaded or painted once, however many tokens have it. */
export class Faces {
  private readonly ready = new Map<string, Texture>();
  private readonly loading = new Map<string, Promise<Texture>>();

  constructor(private readonly load: (image: string) => Promise<Texture>) {}

  /** The one of a token. Until its image arrives, or if it does not, it has its letter. */
  of(name: string, image: string | undefined, arrived: (face: Texture) => void): Texture {
    const loaded = image && this.ready.get(image);
    if (loaded) {
      return loaded;
    }
    if (image) {
      this.fetch(image).then(arrived, () => undefined);
    }
    return this.letter(name);
  }

  dispose(): void {
    this.ready.forEach((texture) => texture.dispose());
    this.ready.clear();
  }

  private fetch(image: string): Promise<Texture> {
    const again = this.loading.get(image);
    if (again) {
      return again;
    }
    const face = this.load(image).then((texture) => {
      this.ready.set(image, texture);
      return texture;
    });
    this.loading.set(image, face);
    return face;
  }

  /** Several goblins are of the same family, so the number at the end does not count. */
  private letter(name: string): Texture {
    const family = name.replace(/[\s#]*\d+$/, '') || name;
    const before = this.ready.get(`letter ${family}`);
    if (before) {
      return before;
    }
    const { colour, metal, shape } = armsOf(family);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const pen = canvas.getContext('2d')!;
    pen.scale(SIZE / 100, SIZE / 100);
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
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    this.ready.set(`letter ${family}`, texture);
    return texture;
  }
}
