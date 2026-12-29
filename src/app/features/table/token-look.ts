import { TokenView } from '../../core/api/models';
import { armsOf } from '../../shared/codex/arms';

/** The ones that only the DM moves. */
const NOBODYS = '#a01f18';

/** The colour of a person, which is the one of their shield. */
export const colourOf = (account: string): string => armsOf(account).colour;

/** The most letters that a name can have. */
const LONGEST = 40;

export const ringOf = ({ owner }: TokenView): string => (owner ? colourOf(owner) : NOBODYS);

/** How D&D calls each size, which is how many squares it takes up. */
export const SIZES: readonly { size: number; name: string }[] = [
  { size: 0.5, name: 'Diminuta (media casilla)' },
  { size: 1, name: 'Pequeña o mediana (1 × 1)' },
  { size: 2, name: 'Grande (2 × 2)' },
  { size: 3, name: 'Enorme (3 × 3)' },
  { size: 4, name: 'Gargantuesca (4 × 4)' },
  { size: 6, name: 'Gargantuesca (6 × 6)' },
];

/** "Trasgo" and "Trasgo 2" give "Trasgo 3", so that nobody has to number them. */
export function nextName(name: string, others: Iterable<TokenView>): string {
  const family = name.replace(/\s+\d+$/, '');
  const numbers = [...others]
    .filter((other) => other.name.replace(/\s+\d+$/, '') === family)
    .map((other) => Number(/\s(\d+)$/.exec(other.name)?.[1] ?? 1));
  if (!numbers.length) {
    return name;
  }
  const number = ` ${Math.max(...numbers) + 1}`;
  return family.slice(0, LONGEST - number.length) + number;
}
