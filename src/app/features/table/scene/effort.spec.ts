import { Effort } from './effort';

describe('what is asked of the graphics card', () => {
  const play = (effort: Effort, milliseconds: number, pictures = 30) =>
    Array.from({ length: pictures }, () => effort.took(milliseconds)).some(Boolean);

  it('does not change while it keeps up, although something stops it for a moment', () => {
    const effort = new Effort();

    expect(play(effort, 17)).toBe(false);
    expect(play(effort, 400, 10)).toBe(false);
    expect(play(effort, 17, 20)).toBe(false);
    expect(effort.sharpest).toBe(2);
  });

  it('is less each time that it falls behind, and the shadows are the last thing to go', () => {
    const effort = new Effort();

    expect(play(effort, 60)).toBe(true);
    expect([effort.sharpest, effort.shadows]).toEqual([1.5, true]);
    play(effort, 60, 60);
    expect([effort.sharpest, effort.shadows]).toEqual([1, false]);
    expect(play(effort, 60)).toBe(false);
  });
});
