import { SRGBColorSpace, Texture, Vector2, type WebGLRenderer } from 'three';
import { Area, Mesh, PIECE } from '../../../shared/geometry/area';

/** Brings a piece of the image, as many times smaller as it says. */
export type Piece = (column: number, row: number, seen: string, by: number) => Promise<ImageBitmap>;

/**
 * The image of a map with fog, for a player. It only has the pieces that they have seen something of, and each of them
 * comes again when they see more. What nobody has sent is not here, whoever looks for it.
 */
export class Ground {
  readonly texture: Texture;
  /** What was seen of each piece when it was painted. */
  private readonly painted = new Map<string, string>();
  private readonly width: number;
  private readonly height: number;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly mesh: Mesh,
    private readonly piece: Piece,
    biggest: number,
  ) {
    const longest = Math.max(mesh.width, mesh.height);
    this.by = longest > biggest ? 2 ** Math.ceil(Math.log2(longest / biggest)) : 1;
    this.width = Math.ceil(mesh.width / this.by);
    this.height = Math.ceil(mesh.height / this.by);
    this.texture = blank(this.width, this.height);
    renderer.initTexture(this.texture);
  }

  /** A tablet has less memory, so its image is half as big, or a quarter. */
  private readonly by: number;

  /** Paints what is missing, and ends when all of it is there. */
  async show(seen: Area): Promise<void> {
    const wanted = this.piecesOf(seen).filter(({ key, print }) => this.painted.get(key) !== print);
    const arrived = await Promise.all(
      wanted.map(async (each) => ({
        ...each,
        bitmap: await this.piece(each.column, each.row, each.print, this.by),
      })),
    );
    arrived.forEach(({ key, print, column, row, bitmap }, i) => {
      this.paint(column, row, bitmap, i === arrived.length - 1);
      this.painted.set(key, print);
    });
  }

  private piecesOf(seen: Area) {
    const pieces: { key: string; print: string; column: number; row: number }[] = [];
    for (let row = 0; row * PIECE < this.mesh.height; row++) {
      for (let column = 0; column * PIECE < this.mesh.width; column++) {
        const print = seen.printOf(column, row);
        if (print) {
          pieces.push({ key: `${column} ${row}`, print, column, row });
        }
      }
    }
    return pieces;
  }

  /** The smaller copies are only made once, with the last one. */
  private paint(column: number, row: number, bitmap: ImageBitmap, isTheLast: boolean): void {
    const piece = new Texture(bitmap);
    piece.colorSpace = SRGBColorSpace;
    piece.flipY = false;
    const side = PIECE / this.by;
    // The graphics card counts from the bottom.
    const at = new Vector2(column * side, this.height - row * side - bitmap.height);
    this.texture.generateMipmaps = isTheLast;
    this.renderer.copyTextureToTexture(piece, this.texture, null, at);
    piece.dispose();
    bitmap.close();
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** With room for the whole image and nothing in it. */
function blank(width: number, height: number): Texture {
  const texture = new Texture({ width, height } as HTMLImageElement);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 8;
  texture.userData['width'] = width;
  // Only the room for it, because the pieces come later.
  texture.source.dataReady = false;
  texture.needsUpdate = true;
  return texture;
}
