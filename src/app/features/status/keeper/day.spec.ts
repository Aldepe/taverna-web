import { PulseResponse } from '../../../core/api/models';
import { heightOf, momentAt, PLOT, readDay } from './day';

const NOW = new Date(2026, 11, 31, 22, 0);
const MINUTE = 60_000;

const pulse = (minutesAgo: number, more: Partial<PulseResponse> = {}): PulseResponse => ({
  at: new Date(NOW.getTime() - minutesAgo * MINUTE).toISOString(),
  speed: { answers: 10, half: 10, most: 40, slow: 90 },
  here: 0,
  messages: 0,
  failures: 0,
  ...more,
});
const quiet = { speed: { answers: 0, half: 0, most: 0, slow: 0 } };

describe('the drawing of a day', () => {
  it('goes from this time yesterday to now', () => {
    const day = readDay([pulse(24 * 60), pulse(12 * 60), pulse(0)], NOW);

    expect(day.moments.map(({ x }) => x)).toEqual([
      PLOT.left,
      (PLOT.left + PLOT.right) / 2,
      PLOT.right,
    ]);
  });

  it('has a scale with round numbers in which everything fits', () => {
    const slow = { speed: { answers: 3, half: 20, most: 130, slow: 300 } };

    expect(readDay([pulse(5), pulse(0)], NOW).steps).toEqual([0, 12.5, 25, 37.5, 50]);
    expect(readDay([pulse(5, slow), pulse(0)], NOW).steps).toEqual([0, 50, 100, 150, 200]);
    expect(heightOf(200, { steps: [0, 100, 200] })).toBe(PLOT.top);
    expect(heightOf(0, { steps: [0, 100, 200] })).toBe(PLOT.bottom);
  });

  it('leaves a gap while Taverna was closed, and where nobody asked for anything', () => {
    const lines = (path: string) => path.split('M').length - 1;

    expect(lines(readDay([pulse(20), pulse(15), pulse(10)], NOW).most)).toBe(1);
    expect(lines(readDay([pulse(120), pulse(115), pulse(10)], NOW).most)).toBe(2);
    expect(lines(readDay([pulse(20), pulse(15, quiet), pulse(10)], NOW).most)).toBe(2);
    expect(lines(readDay([pulse(20), pulse(15, quiet), pulse(10)], NOW).people)).toBe(1);
    expect(readDay([pulse(15, quiet)], NOW).most).toBe('');
  });

  it('says the hours that are easy to place', () => {
    const { ticks } = readDay([], NOW);

    expect(ticks.map(({ at }) => at.getHours())).toEqual([0, 6, 12, 18]);
    expect(ticks[0].at.getDate()).toBe(31);
  });

  it('has a table with the same, hour by hour', () => {
    const { hours } = readDay(
      [
        pulse(70, { here: 2 }),
        pulse(65, { here: 4, failures: 1, speed: { answers: 1, half: 30, most: 80, slow: 80 } }),
        pulse(10, quiet),
      ],
      NOW,
    );

    expect(hours).toEqual([
      { at: new Date(2026, 11, 31, 21), here: 0, failures: 0 },
      { at: new Date(2026, 11, 31, 20), half: 20, most: 80, here: 4, failures: 1 },
    ]);
  });

  it('finds the moment that is under the pointer', () => {
    const { moments } = readDay([pulse(24 * 60), pulse(0)], NOW);

    expect(momentAt(moments, 100)).toBe(moments[0]);
    expect(momentAt(moments, 700)).toBe(moments[1]);
    expect(momentAt([], 700)).toBeUndefined();
  });
});
