import { SpellDeedView, SpellRollView } from '../api/models';
import { abilityCalled } from '../heroes/words';

/** What each kind of damage is called in English. */
const TYPES: Readonly<Record<string, string>> = {
  ...{ acid: 'ácido', bludgeoning: 'contundente', slashing: 'cortante', cold: 'frío' },
  ...{ fire: 'fuego', force: 'fuerza', necrotic: 'necrótico', piercing: 'perforante' },
  ...{ psychic: 'psíquico', radiant: 'radiante', lightning: 'relámpago', thunder: 'trueno' },
  ...{ poison: 'veneno' },
};
const SPANISH = Object.values(TYPES).join('|');
const ENGLISH = Object.keys(TYPES).join('|');
const DICE = String.raw`(\d+d\d+(?: ?\+ ?\d+)?)`;
const ABILITY = String.raw`( (?:más tu|\+ your|plus your)[^.]*?(?:aptitud mágica|ability modifier))?`;

type Read = (found: RegExpMatchArray) => Omit<SpellRollView, 'as'>;

const rolled = (dice: string, type = '', ability = ''): Omit<SpellRollView, 'as'> => ({
  dice: dice.replace(/ ?\+ ?/, ' + '),
  ...(type && { type: TYPES[type.toLowerCase()] ?? type.toLowerCase() }),
  ...(ability && { ability: true }),
});

/** Each way of saying what happens, from the clearest one. */
const WAYS: readonly [RegExp, SpellRollView['as'], Read][] = [
  [
    new RegExp(`${DICE} (?:puntos )?(?:de )?daño (?:de )?(${SPANISH})`, 'gi'),
    'DAMAGE',
    ([, dice, type]) => rolled(dice, type),
  ],
  [
    new RegExp(`daño (?:de )?(${SPANISH}) igual a ${DICE}${ABILITY}`, 'gi'),
    'DAMAGE',
    ([, type, dice, ability]) => rolled(dice, type, ability),
  ],
  [
    new RegExp(`${DICE}${ABILITY} (${ENGLISH}) damage`, 'gi'),
    'DAMAGE',
    ([, dice, ability, type]) => rolled(dice, type, ability),
  ],
  [
    new RegExp(`puntos de golpe igual a ${DICE}${ABILITY}`, 'gi'),
    'HEAL',
    ([, dice, ability]) => rolled(dice, '', ability),
  ],
  [
    new RegExp(`hit points equal to ${DICE}${ABILITY}`, 'gi'),
    'HEAL',
    ([, dice, ability]) => rolled(dice, '', ability),
  ],
  [
    new RegExp(`(?:recuperan? ${DICE} puntos de golpe|regains? ${DICE} hit points)`, 'gi'),
    'HEAL',
    ([, dice, english]) => rolled(dice ?? english),
  ],
  [
    new RegExp(`${DICE} (?:puntos de golpe temporales|temporary hit points)`, 'gi'),
    'TEMPORARY',
    ([, dice]) => rolled(dice),
  ],
];

const LATER =
  /(?:con un espacio de conjuro de nivel superior|a niveles superiores|mejora de truco|using a higher-level spell slot|at higher levels|cantrip upgrade)[.:*]*\s*/i;
const HIGHER = new RegExp(
  `(?:aumentan?|increases?)[^.]*? (?:en|by) ${DICE} (?:por cada|for (?:each|every)) (dos|two)?`,
  'i',
);
const STRONGER = /(?:aumenta en|increases by) \d+d\d+ (?:cuando|when)/i;

/** What has to be rolled for a spell that somebody has written, so that touching it is enough. */
export function deedOfSpell(text: string, level: number): SpellDeedView | undefined {
  const [now, later = ''] = text.replace(/\*+/g, '').split(LATER);
  const attack = /ataque de conjuro (a distancia|cuerpo a cuerpo)/i.exec(now)?.[1];
  const english = /(ranged|melee) spell attack/i.exec(now)?.[1];
  const [, spanish, other] =
    /tirada de salvación de (\p{L}+)|(\p{L}+) saving throw/iu.exec(now) ?? [];
  const save = abilityCalled(spanish ?? other ?? '');
  const rolls = rollsIn(now);
  const [, more, two] = HIGHER.exec(later) ?? [];
  if (more && rolls.length) {
    rolls[0] = { ...rolls[0], higher: more, every: two ? 2 : 1 };
  }
  if (!attack && !english && !save && !rolls.length) {
    return undefined;
  }
  const isFar = /distancia|ranged/i.test(attack ?? english ?? '');
  return {
    ...((attack ?? english) && { attack: isFar ? 'RANGED' : 'MELEE' }),
    ...(save && { save }),
    ...(save && /la mitad|half as much|half the damage/i.test(now) && { half: true }),
    ...(rolls.length && { rolls }),
    ...(level === 0 && STRONGER.test(later) && { cantrip: true }),
  };
}

/** The ones of the first sentence that has any. The others are for later, or for something special. */
function rollsIn(text: string): SpellRollView[] {
  for (const sentence of text.split(/(?<=[.;:])\s+|\n+/)) {
    const taken: { from: number; to: number; roll: SpellRollView }[] = [];
    for (const [way, as, read] of WAYS) {
      for (const found of sentence.matchAll(way)) {
        const [from, to] = [found.index, found.index + found[0].length];
        if (!taken.some((each) => from < each.to && to > each.from)) {
          taken.push({ from, to, roll: { ...read(found), as } });
        }
      }
    }
    if (taken.length) {
      return taken.sort((one, other) => one.from - other.from).map(({ roll }) => roll);
    }
  }
  return [];
}
