/** How many pixels has each side of the pieces in which an image travels. */
export const PIECE = 512;

const SMALLEST_CELL = 4;
const MOST_CELLS = 512;

/** A fine net over an image, to say which parts of it somebody has seen. The server makes the same one. */
export interface Mesh {
  readonly width: number;
  readonly height: number;
  /** How many pixels of the image each cell has on each side. */
  readonly cell: number;
  readonly columns: number;
  readonly rows: number;
}

export function meshOver({ width, height }: { width: number; height: number }): Mesh {
  let cell = SMALLEST_CELL;
  while (Math.max(width, height) > cell * MOST_CELLS) {
    cell *= 2;
  }
  return { width, height, cell, columns: Math.ceil(width / cell), rows: Math.ceil(height / cell) };
}

/** Some of the cells of a mesh, with a 1 in each one. It never changes: with something more, it is another one. */
export class Area {
  private constructor(
    readonly mesh: Mesh,
    readonly cells: Uint8Array<ArrayBuffer>,
  ) {}

  static none(mesh: Mesh): Area {
    return new Area(mesh, new Uint8Array(mesh.columns * mesh.rows));
  }

  static all(mesh: Mesh): Area {
    return new Area(mesh, new Uint8Array(mesh.columns * mesh.rows).fill(1));
  }

  /** The cells whose middle is somewhere. The places are in pixels of the image. */
  static where(
    mesh: Mesh,
    isInside: (x: number, y: number) => boolean,
    box: Box = EVERYWHERE,
  ): Area {
    const area = Area.none(mesh);
    const { cell, columns, rows } = mesh;
    const first = (from: number) => Math.max(0, Math.floor(from / cell));
    const last = (to: number, most: number) => Math.min(most, Math.ceil(to / cell));
    for (let row = first(box.top); row < last(box.bottom, rows); row++) {
      for (let column = first(box.left); column < last(box.right, columns); column++) {
        if (isInside((column + 0.5) * cell, (row + 0.5) * cell)) {
          area.cells[row * columns + column] = 1;
        }
      }
    }
    return area;
  }

  /** As it comes from the server: how many are out, how many are in, how many are out again... */
  static read(mesh: Mesh, text = ''): Area {
    const area = Area.none(mesh);
    let at = 0;
    let isIn = false;
    let length = 0;
    let shift = 0;
    for (const letter of atob(text)) {
      const byte = letter.charCodeAt(0);
      length |= (byte & 0x7f) << shift;
      shift += 7;
      if (byte < 0x80) {
        if (isIn) {
          area.cells.fill(1, at, at + length);
        }
        at += length;
        isIn = !isIn;
        length = shift = 0;
      }
    }
    return area;
  }

  toText(): string {
    const { cells } = this;
    let text = '';
    let isIn = 0;
    for (let at = 0; at < cells.length; isIn ^= 1) {
      const next = cells.indexOf(isIn ^ 1, at);
      const end = next < 0 ? cells.length : next;
      let left = end - at;
      for (; left > 0x7f; left >>>= 7) {
        text += String.fromCharCode((left & 0x7f) | 0x80);
      }
      text += String.fromCharCode(left);
      at = end;
    }
    return btoa(text);
  }

  get isEmpty(): boolean {
    return !this.cells.includes(1);
  }

  has(x: number, y: number): boolean {
    const { cell, columns, rows } = this.mesh;
    const inside = (at: number, most: number) =>
      Math.max(0, Math.min(most - 1, Math.floor(at / cell)));
    return !!this.cells[inside(y, rows) * columns + inside(x, columns)];
  }

  with(more: Area): Area {
    return new Area(
      this.mesh,
      this.cells.map((cell, i) => cell | more.cells[i]),
    );
  }

  without(less: Area): Area {
    return new Area(
      this.mesh,
      this.cells.map((cell, i) => cell & ~less.cells[i]),
    );
  }

  /** What both of them have. */
  and(other: Area): Area {
    return new Area(
      this.mesh,
      this.cells.map((cell, i) => cell & other.cells[i]),
    );
  }

  /**
   * Something short that is different when what is seen of a piece is different. Without anything to see, there is none.
   * The server does the same sum.
   */
  printOf(pieceColumn: number, pieceRow: number): string | undefined {
    const { cell, columns, rows } = this.mesh;
    const each = PIECE / cell;
    const right = Math.min(columns, (pieceColumn + 1) * each);
    let print = 0x811c9dc5;
    let isSeen = false;
    for (let row = pieceRow * each; row < Math.min(rows, (pieceRow + 1) * each); row++) {
      for (let first = pieceColumn * each; first < right; first += 8) {
        let eight = 0;
        for (let column = first; column < Math.min(right, first + 8); column++) {
          eight |= this.cells[row * columns + column] << (column - first);
        }
        isSeen ||= eight > 0;
        print = Math.imul(print ^ eight, 0x01000193);
      }
    }
    return isSeen ? (print >>> 0).toString(16) : undefined;
  }
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const EVERYWHERE: Box = { left: 0, top: 0, right: Infinity, bottom: Infinity };
