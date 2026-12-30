import { AbilitiesView, MonsterView } from '../api/models';
import { ABILITIES, modifier, valueOf } from './words';

/** What each challenge is worth. The ones from 1 to 30 are in a row. */
const FRACTIONS: Record<string, number> = { '0': 10, '1/8': 25, '1/4': 50, '1/2': 100 };
const WHOLES = [
  ...[200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900],
  ...[7200, 8400, 10_000, 11_500, 13_000, 15_000, 18_000, 20_000, 22_000, 25_000],
  ...[33_000, 41_000, 50_000, 62_000, 75_000, 90_000, 105_000, 120_000, 135_000, 155_000],
];

export const CHALLENGES = [...Object.keys(FRACTIONS), ...WHOLES.map((_, i) => `${i + 1}`)];

/** What goes with a challenge in the rules. The DM can change it later. */
export const worthOf = (
  challenge: string,
): Pick<MonsterView, 'challenge' | 'experience' | 'proficiency'> => ({
  challenge,
  experience: FRACTIONS[challenge] ?? WHOLES[Number(challenge) - 1],
  proficiency: 2 + Math.floor((Math.max(1, valueOf(challenge)) - 1) / 4),
});

/** Whoever is good at saving themselves still is when the ability changes. */
export function withScore(
  abilities: AbilitiesView,
  ability: keyof AbilitiesView,
  score: number,
): AbilitiesView {
  const { score: before, save } = abilities[ability];
  return {
    ...abilities,
    [ability]: { score, save: save + modifier(score) - modifier(before) },
  };
}

/** Somebody about whom nothing has been written yet. */
export const NOBODY: MonsterView = {
  ...{ type: 'HUMANOID', sizes: ['MEDIUM'], tags: '', alignment: 'sin alineamiento' },
  emblem: { drawing: 'monster-grasp', enamel: 'BLUE' },
  ...{ armorClass: 10, initiative: 0, hitPoints: 10, hitDice: '', speed: '9 m' },
  abilities: Object.fromEntries(
    ABILITIES.map(([ability]) => [ability, { score: 10, save: 0 }]),
  ) as unknown as AbilitiesView,
  details: { senses: 'Percepción pasiva 10' },
  ...worthOf('1/4'),
};
