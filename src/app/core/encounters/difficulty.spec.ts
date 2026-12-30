import { difficultyOf, MOST } from './difficulty';

const some = (experience: number, count = 1) => ({ experience, count });

describe('how hard an encounter is', () => {
  it('is in the examples of the rules', () => {
    // Four characters of level 1 can face 200 points without much trouble.
    expect(difficultyOf(4, 1, [some(200)])).toEqual({
      ...{ experience: 200, weight: 1, name: 'Dificultad baja' },
    });
    expect(difficultyOf(5, 3, [some(450, 2), some(25, 9)])).toEqual({
      ...{ experience: 1125, weight: 2, name: 'Dificultad moderada' },
    });
    expect(difficultyOf(6, 15, [some(18_000, 2), some(5000, 2)]).name).toBe('Dificultad alta');
  });

  it('goes up little by little', () => {
    const weights = [100, 700, 900, 1500, 1700].map(
      (points) => difficultyOf(4, 3, [some(points)]).weight,
    );

    expect(weights).toEqual([...weights].sort((one, other) => one - other));
    expect(difficultyOf(4, 3, [some(750)]).weight).toBeCloseTo(1.5);
  });

  it('has an end, however many they are', () => {
    expect(difficultyOf(1, 1, [some(155_000, 40)])).toMatchObject({
      ...{ weight: MOST, name: 'Más que alta' },
    });
  });

  it('is nothing without enemies', () => {
    expect(difficultyOf(4, 1, [])).toEqual({ experience: 0, weight: 0, name: 'Sin enemigos' });
  });
});
