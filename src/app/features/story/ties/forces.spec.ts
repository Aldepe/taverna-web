import { settle, Star } from './forces';

/** They begin on a spiral, as in the page. */
const sky = (...ids: string[]) =>
  new Map<string, Star>(
    ids.map((id, i) => {
      const angle = i * 2.4;
      const [x, y] = [Math.cos(angle) * (90 + i * 9), Math.sin(angle) * (60 + i * 6)];
      return [id, { x, y, vx: 0, vy: 0 }];
    }),
  );
const between = (a: Star, b: Star) => Math.hypot(a.x - b.x, a.y - b.y);

describe('the stars', () => {
  it('end up near what they have to do with, and far from everything else', () => {
    const stars = sky('brais', 'elvira', 'tomas', 'ilse', 'sal', 'faro');

    settle(stars, [{ from: 'brais', to: 'faro' }], 1.8);

    const [brais, elvira, tomas, ilse, sal, faro] = stars.values();
    const others = [elvira, tomas, ilse, sal].map((other) => between(brais, other));
    expect(between(brais, faro)).toBeLessThan(others.reduce((sum, far) => sum + far) / 4);
    for (const a of stars.values()) {
      for (const b of stars.values()) {
        expect(a === b || between(a, b) > 80).toBe(true);
      }
    }
  });

  it('stay around the middle, however many they are', () => {
    const stars = sky(...Array.from({ length: 90 }, (_, i) => `star ${i}`));

    settle(stars, [], 1.8);

    const all = [...stars.values()];
    const middle = (way: 'x' | 'y') => all.reduce((sum, star) => sum + star[way], 0) / all.length;
    expect(Math.abs(middle('x'))).toBeLessThan(60);
    expect(Math.abs(middle('y'))).toBeLessThan(60);
    const nearest = Math.min(...all.slice(1).map((star) => between(all[0], star)));
    expect(nearest).toBeGreaterThan(60);
  });

  it('do not all stay in the same place although they begin there', () => {
    const stars = new Map(['one', 'two'].map((id) => [id, { x: 0, y: 0, vx: 0, vy: 0 }]));

    settle(stars, [], 1.8);

    expect(between(stars.get('one')!, stars.get('two')!)).toBeGreaterThan(60);
  });
});
