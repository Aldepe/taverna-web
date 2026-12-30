import { EntryKind, EntryRowView } from '../api/models';
import {
  EQUIPMENT,
  familyOf,
  FEATS,
  ITEMS,
  kindOf,
  levelOf,
  OPTIONS,
  RARITIES,
  SCHOOLS,
} from './words';
import { IconName } from '../../shared/codex/icon';

/** Each part of the catalogue has its page, its filters and its list. */
export type Shelf = 'MONSTERS' | 'HEROES' | 'SPELLS' | 'THINGS' | 'RULES';

interface About {
  name: string;
  /** Its part of the address of a campaign. */
  path: string;
  icon: IconName;
  colour: string;
  kinds: EntryKind[];
  /** What to write in the box, and how to count what has been found. */
  hint: string;
  one: string;
  many: string;
}

export const SHELVES: Record<Shelf, About> = {
  MONSTERS: {
    ...{ name: 'Bestiario', path: 'bestiario', icon: 'beast', colour: '#5a2b74' },
    kinds: ['MONSTER'],
    ...{ hint: 'Un nombre, en español o en inglés', one: 'monstruo', many: 'monstruos' },
  },
  HEROES: {
    ...{ name: 'Clases y especies', path: 'clases', icon: 'person', colour: '#7a3b16' },
    kinds: ['CLASS', 'SUBCLASS', 'SPECIES', 'BACKGROUND', 'FEAT'],
    ...{ hint: 'Paladín, elfo, soldado, alerta…', one: 'opción', many: 'opciones' },
  },
  SPELLS: {
    ...{ name: 'Conjuros', path: 'conjuros', icon: 'spell', colour: '#1e3f90' },
    kinds: ['SPELL'],
    ...{ hint: 'Un conjuro, en español o en inglés', one: 'conjuro', many: 'conjuros' },
  },
  THINGS: {
    ...{ name: 'Equipo y objetos', path: 'equipo', icon: 'item', colour: '#1f7468' },
    kinds: ['EQUIPMENT', 'MAGIC_ITEM'],
    ...{ hint: 'Una espada, una poción…', one: 'objeto', many: 'objetos' },
  },
  RULES: {
    ...{ name: 'Reglas', path: 'reglas', icon: 'rules', colour: '#74512a' },
    kinds: ['RULE'],
    ...{ hint: 'Cobertura, agarrado, descanso…', one: 'regla', many: 'reglas' },
  },
};

/** In the order of the index. The first one is only for the DM. */
export const ALL_SHELVES: readonly Shelf[] = ['MONSTERS', 'HEROES', 'SPELLS', 'THINGS', 'RULES'];

/** Where a DM can put what is in their own books. The monsters have another way of being written. */
export const OWN_SHELVES: readonly Shelf[] = ['HEROES', 'SPELLS', 'THINGS'];

export const shelfOf = (kind: EntryKind): Shelf =>
  ALL_SHELVES.find((shelf) => SHELVES[shelf].kinds.includes(kind))!;

/** What is said of an entry under its name in a list. */
export function detailOf(row: EntryRowView): string {
  const { kind, monster, spell, equipment, magicItem, rule, feat, own, ruleset, inEnglish } = row;
  return [
    own && 'Tuyo',
    monster && kindOf(monster),
    spell && `${levelOf(spell.level)} · ${SCHOOLS[spell.school].toLowerCase()}`,
    spell?.concentration && 'concentración',
    spell?.ritual && 'ritual',
    equipment && EQUIPMENT[equipment.category],
    equipment?.cost,
    magicItem && ITEMS[magicItem.category],
    magicItem && RARITIES[magicItem.rarity].toLowerCase(),
    rule && familyOf(rule.family, rule.group),
    feat ? FEATS[feat.category] : OPTIONS.find((option) => option.kind === kind)?.one,
    ruleset === '2014' && 'reglas de 2014',
    inEnglish && 'en inglés',
  ]
    .filter(Boolean)
    .join(' · ');
}
