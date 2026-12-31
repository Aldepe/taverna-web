import { curve, findTrip, inDays, inKilometres, lengthOf, Road, simplified } from './roads';

const at = (x: number, y: number) => ({ x, y });
const road = (id: string, from: string, to: string, ...line: [number, number][]): Road => ({
  ...{ id, from, to, surface: 'LAND' },
  line: line.map(([x, y]) => at(x, y)),
});

describe('the roads', () => {
  it('go softly by all their places', () => {
    const line = curve([at(0, 0), at(100, 0), at(100, 100)]);

    expect(line[0]).toEqual(at(0, 0));
    expect(line[10]).toEqual(at(100, 0));
    expect(line.at(-1)).toEqual(at(100, 100));
    expect(line).toHaveLength(21);
    expect(lengthOf(line)).toBeGreaterThan(200);
    expect(lengthOf(line)).toBeLessThan(215);
    expect(curve([at(0, 0), at(5, 5)])).toEqual([at(0, 0), at(5, 5)]);
  });

  it('keep only the places that matter', () => {
    const drawn = Array.from({ length: 101 }, (_, i) => at(i, i < 50 ? 0.3 * (i % 2) : i - 50));

    const line = simplified(drawn, 1);

    expect(line.length).toBeLessThan(6);
    expect(line[0]).toEqual(at(0, 0));
    expect(line.at(-1)).toEqual(at(100, 50));
  });

  it('take by the quickest way, whatever the end of each one is', () => {
    const roads = [
      road('coast', 'harbour', 'salt', [0, 0], [0, 50]),
      road('hill', 'lighthouse', 'salt', [90, 50], [0, 50]),
      road('long', 'harbour', 'lighthouse', [0, 0], [300, 0], [90, 50]),
    ];

    expect(findTrip(roads, 'harbour', 'lighthouse')).toEqual({
      ...{ by: ['coast', 'hill'], land: 140, sea: 0 },
      line: [at(0, 0), at(0, 50), at(90, 50)],
    });
    expect(findTrip(roads, 'lighthouse', 'harbour')?.line).toEqual([
      ...[at(90, 50), at(0, 50), at(0, 0)],
    ]);
    expect(findTrip(roads, 'harbour', 'cave')).toBeUndefined();
    expect(findTrip(roads, 'harbour', 'harbour')).toBeUndefined();
  });

  it('are quicker by sea', () => {
    const roads: Road[] = [
      road('walk', 'harbour', 'island', [0, 0], [100, 0]),
      { ...road('sail', 'harbour', 'island', [0, 0], [0, 80], [80, 80]), surface: 'SEA' },
    ];

    expect(findTrip(roads, 'harbour', 'island')).toMatchObject({ by: ['sail'], land: 0, sea: 160 });
  });

  it('say how long they are in words', () => {
    expect(inKilometres(7.46)).toBe('7,5 km');
    expect(inKilometres(1234.4)).toBe('1234 km');
    expect(inDays(1)).toBe('menos de una hora');
    expect(inDays(4)).toBe('1 hora');
    expect(inDays(18)).toBe('4 horas');
    expect(inDays(36)).toBe('1 día');
    expect(inDays(90)).toBe('2 días y medio');
    expect(inDays(90, 0, 45)).toBe('2 días');
    expect(inDays(36, 72)).toBe('2 días');
  });
});
