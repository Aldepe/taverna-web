import { DUEL, type Moment, momentAt, STRIKE } from './story';

const STEP = 1 / 120;
const moments = Array.from({ length: Math.round(DUEL / STEP) + 1 }, (_, i) => momentAt(i * STEP));

/** The longest way that something goes in a second, also from the end of the duel to its start. */
const fastest = (far: (a: Moment, b: Moment) => number) =>
  Math.max(...moments.slice(1).map((moment, i) => far(moments[i], moment) / STEP));

describe('the story of the duel', () => {
  it('starts again where it ended', () => {
    const [first, last] = [moments[0], moments[moments.length - 1]];

    expect(last.flight.at.distanceTo(first.flight.at)).toBeLessThan(0.01);
    expect(last.eye.distanceTo(first.eye)).toBeLessThan(0.01);
    expect(last.stance.lean).toBeCloseTo(first.stance.lean);
  });

  it('never jumps', () => {
    expect(fastest((a, b) => a.flight.at.distanceTo(b.flight.at))).toBeLessThan(30);
    expect(fastest((a, b) => a.flight.turn.angleTo(b.flight.turn))).toBeLessThan(3);
    expect(fastest((a, b) => a.eye.distanceTo(b.eye))).toBeLessThan(3);
    expect(fastest((a, b) => a.target.distanceTo(b.target))).toBeLessThan(2);
  });

  it('never puts the dragon under the ground', () => {
    expect(Math.min(...moments.map(({ flight }) => flight.at.y))).toBeGreaterThan(2);
  });

  it('only has fire between the turn and the charge', () => {
    expect(momentAt(6).breath).toBe(0);
    expect(momentAt(9).breath).toBe(1);
    expect(momentAt(STRIKE).breath).toBe(0);
  });

  it('almost stops the time when the lance strikes', () => {
    expect(momentAt(STRIKE).pace).toBeCloseTo(0.22);
    expect(momentAt(STRIKE + 1).pace).toBe(1);
  });
});
