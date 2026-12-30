import { GridView } from '../../core/api/models';
import { distance, freePlace, gridFromMark, next, snap, squareAt } from './grid';

const squares: GridView = { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 };
const rows: GridView = { ...squares, kind: 'HEX_ROWS' };
const columns: GridView = { ...squares, kind: 'HEX_COLUMNS' };
const ROW = 100 * (Math.sqrt(3) / 2);

const near = ({ x, y }: { x: number; y: number }) => ({ x: +x.toFixed(3), y: +y.toFixed(3) });

describe('a grid of squares', () => {
  it('puts each token where its size fits', () => {
    const here = { x: 260, y: 338 };

    expect(snap(squares, here, 1)).toEqual({ x: 250, y: 350 });
    expect(snap(squares, here, 2)).toEqual({ x: 300, y: 300 });
    expect(snap(squares, here, 3)).toEqual({ x: 250, y: 350 });
    // Four tiny ones fit in the same square.
    expect(snap(squares, here, 0.5)).toEqual({ x: 275, y: 325 });
  });

  it('can begin anywhere', () => {
    expect(snap({ ...squares, x: 20, y: -30 }, { x: 260, y: 338 }, 1)).toEqual({ x: 270, y: 320 });
  });

  it('counts a diagonal as one, as in D&D', () => {
    expect(distance(squares, { x: 50, y: 50 }, { x: 350, y: 250 })).toBe(3);
    expect(distance(squares, { x: 50, y: 50 }, { x: 50, y: 50 })).toBe(0);
  });

  it('goes square by square with the keyboard', () => {
    expect(next(squares, { x: 250, y: 350 }, 1, 1, 0)).toEqual({ x: 350, y: 350 });
    expect(next(squares, { x: 300, y: 300 }, 2, 0, -1)).toEqual({ x: 300, y: 200 });
    // From between two squares it also ends up in one.
    expect(next(squares, { x: 262, y: 331 }, 1, -1, 0)).toEqual({ x: 150, y: 350 });
  });

  it('says the column and the row counting from the corner of the map', () => {
    expect(squareAt(squares, { x: 250, y: 350 })).toEqual({ column: 3, row: 4 });
    expect(squareAt({ ...squares, x: 20, y: 0 }, { x: 10, y: 50 })).toEqual({ column: 1, row: 1 });
    expect(squareAt({ ...squares, x: 20, y: 0 }, { x: 70, y: 50 })).toEqual({ column: 2, row: 1 });
  });
});

describe('a grid of hexagons', () => {
  it('puts a token in the middle, and a big one where three of them meet', () => {
    expect(near(snap(rows, { x: 12, y: -20 }, 1))).toEqual({ x: 0, y: 0 });
    expect(near(snap(rows, { x: 60, y: 90 }, 1))).toEqual(near({ x: 50, y: ROW }));
    expect(near(snap(rows, { x: 5, y: 50 }, 2))).toEqual(near({ x: 0, y: 100 / Math.sqrt(3) }));
  });

  it('is the same lying down', () => {
    expect(near(snap(columns, { x: 90, y: 60 }, 1))).toEqual(near({ x: ROW, y: 50 }));
    expect(near(snap(columns, { x: 50, y: 5 }, 2))).toEqual(near({ x: 100 / Math.sqrt(3), y: 0 }));
  });

  it('counts the ones on the way', () => {
    expect(distance(rows, { x: 0, y: 0 }, { x: 300, y: 0 })).toBe(3);
    expect(distance(rows, { x: 0, y: 0 }, { x: 50, y: ROW })).toBe(1);
    expect(distance(rows, { x: 0, y: 0 }, { x: 0, y: 2 * ROW })).toBe(2);
    expect(distance(columns, { x: 0, y: 0 }, { x: 0, y: 300 })).toBe(3);
  });

  it('goes up and down without drifting to one side', () => {
    const up = next(rows, { x: 0, y: 0 }, 1, 0, -1);
    const further = next(rows, up, 1, 0, -1);

    expect(near(up)).toEqual(near({ x: 50, y: -ROW }));
    expect(near(further)).toEqual(near({ x: 0, y: -2 * ROW }));
    expect(near(next(columns, { x: 0, y: 0 }, 1, 1, 0))).toEqual(near({ x: ROW, y: 50 }));
    expect(near(next(rows, { x: 0, y: 0 }, 1, -1, 0))).toEqual({ x: -100, y: 0 });
  });
});

describe('the grid that a map has printed', () => {
  it('comes out of marking three squares by three on it', () => {
    const found = gridFromMark(squares, { x: 730, y: 445 }, { x: 520, y: 235 });

    expect(found).toEqual({ ...squares, size: 70, x: 520 % 70, y: 235 % 70 });
    expect(snap(found, { x: 560, y: 270 }, 1)).toEqual({ x: 555, y: 270 });
  });

  it('starts in the middle of a hexagon', () => {
    const { x, y } = gridFromMark(rows, { x: 0, y: 0 }, { x: 300, y: 300 });

    expect({ x, y }).toEqual({ x: 50, y: 50 });
  });
});

describe('a free place', () => {
  it('is the nearest one that nobody has', () => {
    const middle = { x: 550, y: 550 };
    const around = (ring: number) =>
      [-1, 0, 1].flatMap((x) =>
        [-1, 0, 1].map((y) => ({ x: 550 + x * 100 * ring, y: 550 + y * 100 * ring })),
      );

    expect(freePlace(squares, middle, [])).toEqual(middle);
    expect(freePlace(squares, { x: 520, y: 590 }, [])).toEqual(middle);
    const next = freePlace(squares, middle, [middle]);
    expect(Math.max(Math.abs(next.x - 550), Math.abs(next.y - 550))).toBe(100);
    const far = freePlace(squares, middle, around(1));
    expect(Math.max(Math.abs(far.x - 550), Math.abs(far.y - 550))).toBe(200);
  });

  it('has room for a big one, and nobody is under it', () => {
    const dragon = { x: 600, y: 600, size: 2 };
    const taken = [{ x: 550, y: 550 }];

    const place = freePlace(squares, dragon, taken, 2);
    expect(Math.max(Math.abs(place.x - 550), Math.abs(place.y - 550))).toBe(150);
    const goblin = freePlace(squares, dragon, [dragon]);
    expect(Math.max(Math.abs(goblin.x - 600), Math.abs(goblin.y - 600))).toBe(150);
  });
});
