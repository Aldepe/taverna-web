import { CreatureView, TokenView } from '../app/core/api/models';

type More = Partial<Omit<TokenView, 'creature'>> &
  Partial<Omit<CreatureView, 'health'>> & {
    /** What is left, and how much there was. Without it, nobody counts them. */
    points?: number;
    most?: number;
    bonus?: number;
  };

/** A token with its creature, as the DM gets it. Its creature is called like the token, with something behind. */
export function pretendToken(
  id: string,
  name: string,
  { x = 0, y = 0, rotation = 0, hidden = false, version = 0, ...more }: More = {},
): TokenView {
  const { points, most = points, bonus = 0, ...creature } = more;
  return {
    ...{ id, x, y, rotation, hidden, version },
    creature: {
      ...{ id: `creature of ${id}`, name, size: 1, fallen: points === 0, states: [] },
      health:
        points === undefined
          ? undefined
          : { type: 'NUMBERS', max: most!, current: points, temporary: 0 },
      sheet: { version: 0, initiativeBonus: bonus, speed: '9 m', secrets: { notes: '' } },
      ...creature,
    },
  };
}
