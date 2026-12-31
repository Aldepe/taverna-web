import { Area, meshOver } from './area';

describe('Area', () => {
  /** 25 cells wide and 20 high, each one of four pixels. */
  const small = meshOver({ width: 98, height: 80 });

  it('makes the same mesh as the server', () => {
    expect(small).toEqual({ width: 98, height: 80, cell: 4, columns: 25, rows: 20 });
    expect(meshOver({ width: 2049, height: 1300 })).toMatchObject({ cell: 8, columns: 257 });
    expect(meshOver({ width: 8192, height: 5461 })).toMatchObject({ cell: 16, rows: 342 });
  });

  it('knows which cells have their middle inside', () => {
    const area = Area.where(small, (x, y) => x > 6 && x < 14 && y < 4);

    expect(area.has(7, 1)).toBe(false);
    expect(area.has(8, 1)).toBe(true);
    expect(area.has(13, 3)).toBe(false);
    expect(area.has(8, 5)).toBe(false);
  });

  it('looks for them only where they can be', () => {
    const asked: number[] = [];
    Area.where(small, (x) => asked.push(x) > 0, { left: 8, right: 16, top: 0, bottom: 4 });

    expect(asked).toEqual([10, 14]);
  });

  it('adds and takes away without changing what there was', () => {
    const left = Area.where(small, (x) => x < 50);
    const right = Area.where(small, (x) => x > 40);

    expect(left.with(right).toText()).toBe(Area.all(small).toText());
    expect(left.and(right).has(45, 2)).toBe(true);
    expect(left.and(right).has(20, 2)).toBe(false);
    expect(left.without(left).isEmpty).toBe(true);
    expect(left.has(20, 2)).toBe(true);
  });

  it('travels and comes back the same', () => {
    for (const area of [
      Area.none(small),
      Area.all(small),
      Area.where(small, (x, y) => Math.hypot(x - 50, y - 40) < 30),
      Area.where(small, (x) => x > 60),
    ]) {
      expect(Area.read(small, area.toText()).cells).toEqual(area.cells);
    }
  });

  /** The server has the same numbers in its tests. */
  it('does the same sum as the server', () => {
    const mesh = meshOver({ width: 600, height: 40 });
    const area = Area.where(mesh, (x, y) => {
      const row = Math.floor(y / mesh.cell);
      return row >= 2 && row < 7 && x >= 100 + 10 * row && x <= 560;
    });

    expect(area.toText()).toBe('ygJuKmwtaS9nMmTMAw==');
    expect(area.printOf(0, 0)).toBe('695db80e');
    expect(area.printOf(1, 0)).toBe('5aa9a363');
    expect(Area.none(mesh).printOf(0, 0)).toBeUndefined();
  });
});
