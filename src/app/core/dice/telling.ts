import { Outcome, RolledPieceView, RollKind, RollView } from '../api/models';
import { whatFor } from '../heroes/words';

/** How what somebody has rolled is told in words. */

const OUTCOMES: Record<Outcome, string> = {
  CRITICAL: '¡Crítico!',
  HIT: 'Acierta',
  MISS: 'Falla',
  FUMBLE: '¡Pifia!',
};

const signOf = (minus: boolean) => (minus ? ' − ' : ' + ');

/** "14 (9) + 7": what has been left aside goes between brackets. */
export function sumOf({ dice, bonus }: RolledPieceView): string {
  const counted = dice.filter(({ dropped }) => !dropped);
  const left = dice.filter(({ dropped }) => dropped);
  const sum = counted
    .map(({ value, minus }, i) => (i ? signOf(!!minus) : minus ? '−' : '') + value)
    .join('');
  const aside = left.length ? ` (${left.map(({ value }) => value).join(', ')})` : '';
  const added = bonus ? (sum ? signOf(bonus < 0) + Math.abs(bonus) : `${bonus}`) : '';
  return `${sum}${aside}${added}`;
}

/** With several kinds of damage, each one with its name. */
export function detailOf({ pieces = [], covered, byHand, total }: RollView): string {
  if (covered) {
    return 'Solo tu DM sabe qué ha salido';
  }
  if (byHand) {
    return 'Con dados de verdad';
  }
  return pieces
    .map((piece) => {
      const sum = sumOf(piece);
      // A number alone does not need to be explained.
      return [sum === `${total}` && !piece.type ? '' : sum, piece.type].filter(Boolean).join(' ');
    })
    .filter(Boolean)
    .join(' · ');
}

/** After an attack comes its damage, and both have the name of the weapon. */
const DOES: Partial<Record<RollKind, string>> = {
  ...{ DAMAGE: 'daño', HEALING: 'curación', TEMPORARY: 'puntos temporales' },
};

export function purposeOf({ kind, key, label }: RollView): string {
  const does = label && DOES[kind];
  return whatFor(kind, key, label) + (does ? `, ${does}` : '');
}

/** "Acierta a Trasgo 1", or nothing when it is against nobody. */
export function outcomeOf({ aim, kind }: RollView): string {
  if (!aim) {
    return '';
  }
  if (kind === 'ATTACK') {
    return aim.outcome
      ? `${OUTCOMES[aim.outcome]} ${aim.outcome === 'HIT' ? 'a' : 'contra'} ${aim.name}`
      : `Contra ${aim.name}`;
  }
  return `Para ${aim.name}`;
}

export const isAHit = ({ aim }: RollView): boolean =>
  aim?.outcome === 'HIT' || aim?.outcome === 'CRITICAL';

/** Some points that somebody has to decide about. */
export const isAProposal = ({ aim, kind }: RollView): boolean =>
  !!aim && !aim.settled && /DAMAGE|HEALING|TEMPORARY/.test(kind);
