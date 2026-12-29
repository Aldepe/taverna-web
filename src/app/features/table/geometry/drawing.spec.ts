import { DrawingKind, DrawingView } from '../../../core/api/models';
import { isOver, outline, simplified, toNumbers, toPlaces } from './drawing';

const drawing = (kind: DrawingKind, points: number[], more: Partial<DrawingView> = {}) =>
  ({
    id: 'a',
    kind,
    points,
    colour: 'RED',
    thickness: 'MEDIUM',
    filled: false,
    ...more,
  }) as DrawingView;

describe('a line drawn by hand', () => {
  it('keeps its shape with far fewer points', () => {
    const wave = Array.from({ length: 2000 }, (_, i) => ({ x: i, y: Math.sin(i / 100) * 200 }));

    const kept = simplified(wave, 2);

    expect(kept.length).toBeLessThan(100);
    expect(kept[0]).toEqual(wave[0]);
    expect(kept.at(-1)).toEqual(wave.at(-1));
    for (const { x, y } of wave) {
      const next = kept.findIndex((place) => place.x >= x) || 1;
      const [a, b] = [kept[next - 1], kept[next]];
      const between = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
      expect(Math.abs(between - y)).toBeLessThan(5);
    }
  });

  it('never has more points than the server accepts', () => {
    const scribble = Array.from({ length: 5000 }, (_, i) => ({ x: i, y: i % 2 ? 90 : 0 }));

    expect(simplified(scribble, 1).length).toBeLessThanOrEqual(500);
  });

  it('travels as a list of numbers', () => {
    expect(
      toNumbers([
        { x: 1.26, y: 2 },
        { x: 3, y: 4.04 },
      ]),
    ).toEqual([1.3, 2, 3, 4]);
    expect(toPlaces([1.3, 2, 3, 4])).toEqual([
      { x: 1.3, y: 2 },
      { x: 3, y: 4 },
    ]);
  });
});

describe('the eraser', () => {
  const at = (x: number, y: number) => ({ x, y });

  it('finds a line near the finger', () => {
    const line = drawing('LINE', [0, 0, 100, 0]);

    expect(isOver(line, at(50, 9), 100, 5)).toBe(true);
    expect(isOver(line, at(50, 11), 100, 5)).toBe(false);
    expect(isOver(line, at(120, 0), 100, 5)).toBe(false);
  });

  it('finds the edge of a shape, and its inside when it is filled', () => {
    const square = drawing('RECTANGLE', [0, 0, 100, 100]);

    expect(isOver(square, at(100, 50), 100, 2)).toBe(true);
    expect(isOver(square, at(50, 50), 100, 2)).toBe(false);
    expect(isOver({ ...square, filled: true }, at(50, 50), 100, 2)).toBe(true);
    expect(isOver({ ...square, filled: true }, at(150, 50), 100, 2)).toBe(false);
  });

  it('finds the edge of a circle, whose points are the centre and the edge', () => {
    const circle = drawing('CIRCLE', [0, 0, 30, 40]);

    expect(outline(circle)[0].x).toBeCloseTo(30);
    expect(outline(circle)[0].y).toBeCloseTo(40);
    expect(isOver(circle, at(-50, 0), 100, 2)).toBe(true);
    expect(isOver(circle, at(0, 0), 100, 2)).toBe(false);
  });

  it('finds a text around its middle', () => {
    const text = drawing('TEXT', [100, 100], { words: 'Sala del trono' });

    expect(isOver(text, at(180, 110), 40, 2)).toBe(true);
    expect(isOver(text, at(100, 200), 40, 2)).toBe(false);
  });
});
