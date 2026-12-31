import { CreatureView, Light, TokenView } from '../../core/api/models';
import { newId } from '../../core/new-id';
import { armsOf } from '../../shared/codex/arms';
import { familyOf } from '../../shared/codex/pick';
import { Taken } from '../../shared/geometry/grid';

/** The ones that only the DM moves. */
const NOBODYS = '#a01f18';

/** The colour of a person, which is the one of their shield. */
export const colourOf = (account: string): string => armsOf(account).colour;

/** The most letters that a name can have. */
const LONGEST = 40;

export const ringOf = ({ creature: { owner } }: TokenView): string =>
  owner ? colourOf(owner) : NOBODYS;

/** How D&D calls each size, which is how many squares it takes up. */
export const SIZES: readonly { size: number; name: string }[] = [
  { size: 0.5, name: 'Diminuta (media casilla)' },
  { size: 1, name: 'Pequeña o mediana (1 × 1)' },
  { size: 2, name: 'Grande (2 × 2)' },
  { size: 3, name: 'Enorme (3 × 3)' },
  { size: 4, name: 'Gargantuesca (4 × 4)' },
  { size: 6, name: 'Gargantuesca (6 × 6)' },
];

/** What somebody can carry to see in the dark, with how far it reaches. */
export const LIGHTS: readonly { light: Light; name: string }[] = [
  { light: 'CANDLE', name: 'Una vela (3 m)' },
  { light: 'TORCH', name: 'Una antorcha o Luz (12 m)' },
  { light: 'LAMP', name: 'Una lámpara (13,5 m)' },
  { light: 'LANTERN', name: 'Un farol (18 m)' },
];

/** "Trasgo" and "Trasgo 2" give "Trasgo 3", so that nobody has to number them. */
export function nextName(name: string, others: Iterable<TokenView>): string {
  const family = familyOf(name);
  const numbers = [...others]
    .map(({ creature }) => creature.name)
    .filter((other) => familyOf(other) === family)
    .map((other) => Number(/\s(\d+)$/.exec(other)?.[1] ?? 1));
  if (!numbers.length) {
    return name;
  }
  const number = ` ${Math.max(...numbers) + 1}`;
  return family.slice(0, LONGEST - number.length) + number;
}

/** The places where nobody else fits. */
export const takenBy = (tokens: Iterable<TokenView>): Taken[] =>
  [...tokens].map(({ x, y, creature: { size } }) => ({ x, y, size }));

/** Somebody about whom nothing is known yet. */
export const newCreature = (name: string, image?: string): CreatureView => ({
  ...{ id: newId(), name, image, size: 1, fallen: false, states: [] },
  sheet: { version: 0, initiativeBonus: 0, speed: '', secrets: { notes: '' } },
});

/** Another one of its kind, that has not been in any fight yet. */
export function twinOf(creature: CreatureView, name: string): CreatureView {
  const { health, sheet } = creature;
  const nature = sheet?.secrets?.nature;
  const rested = nature && {
    ...nature,
    powers: nature.powers.map((power) => ({ ...power, used: 0, rolled: undefined })),
  };
  return {
    ...creature,
    ...{ id: newId(), name, fallen: false, states: [] },
    health: health?.type === 'NUMBERS' ? { ...health, current: health.max, temporary: 0 } : health,
    sheet: rested ? { ...sheet, secrets: { ...sheet.secrets!, nature: rested } } : sheet,
  };
}
