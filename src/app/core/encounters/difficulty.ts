/** Of the rules of 2024: how much experience each character of a level can face. Low, moderate and high. */
const BUDGETS: readonly (readonly [number, number, number])[] = [
  ...([
    [50, 75, 100],
    [100, 150, 200],
    [150, 225, 400],
    [250, 375, 500],
    [500, 750, 1100],
  ] as const),
  ...([
    [600, 1000, 1400],
    [750, 1300, 1700],
    [1000, 1700, 2100],
    [1300, 2000, 2600],
    [1600, 2300, 3100],
  ] as const),
  ...([
    [1900, 2900, 4100],
    [2200, 3700, 4700],
    [2600, 4200, 5400],
    [2900, 4900, 6200],
    [3300, 5400, 7800],
  ] as const),
  ...([
    [3800, 6100, 9800],
    [4500, 7200, 11_700],
    [5000, 8700, 14_200],
    [5500, 10_700, 17_200],
    [6400, 13_200, 22_000],
  ] as const),
];

export interface Difficulty {
  /** All the experience that is waiting for them. */
  experience: number;
  /** From 0 to 1 it is low, up to 2 moderate, up to 3 high, and from there it is too much. It never goes over 3.6. */
  weight: number;
  name: string;
}

/** What is over the high one has no end, and the bar has to have one. */
export const MOST = 3.6;

/** How hard it is for so many characters of a level to face all of these. */
export function difficultyOf(
  characters: number,
  level: number,
  enemies: readonly { experience: number; count: number }[],
): Difficulty {
  const experience = enemies.reduce((all, enemy) => all + enemy.experience * enemy.count, 0);
  const [low, moderate, high] = BUDGETS[level - 1].map((each) => each * characters);
  const weight =
    experience <= low
      ? experience / low
      : experience <= moderate
        ? 1 + (experience - low) / (moderate - low)
        : experience <= high
          ? 2 + (experience - moderate) / (high - moderate)
          : Math.min(MOST, 3 + (experience - high) / high);
  return { experience, weight, name: nameOf(weight) };
}

function nameOf(weight: number): string {
  if (!weight) {
    return 'Sin enemigos';
  }
  if (weight > 3) {
    return 'Más que alta';
  }
  return `Dificultad ${weight > 2 ? 'alta' : weight > 1 ? 'moderada' : 'baja'}`;
}
