import {
  AbilitiesView,
  DetailsView,
  EntryKind,
  EntryView,
  EquipmentCategory,
  FactsView,
  FeatCategory,
  FeatureView,
  MagicItemCategory,
  MonsterType,
  MonsterView,
  Rarity,
  RuleFamily,
  SpellSchool,
  SpellView,
  UsesView,
} from '../api/models';

/** The names of the Spanish books. The server only knows them by their keys. */

export type MonsterSize = MonsterView['sizes'][number];
export type CharacterClass = SpellView['classes'][number];

interface Type {
  one: string;
  many: string;
  feminine?: boolean;
  /** The drawing that stands for all of them. */
  drawing: string;
}

export const TYPES: Record<MonsterType, Type> = {
  ABERRATION: { one: 'Aberración', many: 'Aberraciones', feminine: true, drawing: 'eyestalk' },
  CONSTRUCT: { one: 'Autómata', many: 'Autómatas', drawing: 'rock-golem' },
  BEAST: { one: 'Bestia', many: 'Bestias', feminine: true, drawing: 'wolf-head' },
  CELESTIAL: { one: 'Celestial', many: 'Celestiales', drawing: 'angel-wings' },
  OOZE: { one: 'Cieno', many: 'Cienos', drawing: 'slime' },
  DRAGON: { one: 'Dragón', many: 'Dragones', drawing: 'dragon-head' },
  ELEMENTAL: { one: 'Elemental', many: 'Elementales', drawing: 'flame' },
  FEY: { one: 'Feérico', many: 'Feéricos', drawing: 'fairy' },
  GIANT: { one: 'Gigante', many: 'Gigantes', drawing: 'ogre' },
  HUMANOID: { one: 'Humanoide', many: 'Humanoides', drawing: 'spartan-helmet' },
  FIEND: { one: 'Infernal', many: 'Infernales', drawing: 'devil-mask' },
  MONSTROSITY: {
    ...{ one: 'Monstruosidad', many: 'Monstruosidades', feminine: true },
    drawing: 'medusa-head',
  },
  UNDEAD: { one: 'Muerto viviente', many: 'Muertos vivientes', drawing: 'dread-skull' },
  PLANT: { one: 'Planta', many: 'Plantas', feminine: true, drawing: 'deku-tree' },
};

/** For something masculine, and for something feminine. */
export const SIZES: Record<MonsterSize, readonly [string, string]> = {
  TINY: ['Diminuto', 'Diminuta'],
  SMALL: ['Pequeño', 'Pequeña'],
  MEDIUM: ['Mediano', 'Mediana'],
  LARGE: ['Grande', 'Grande'],
  HUGE: ['Enorme', 'Enorme'],
  GARGANTUAN: ['Gargantuesco', 'Gargantuesca'],
};

/** How many squares each size takes up on each side. */
export const SQUARES: Record<MonsterSize, number> = {
  ...{ TINY: 0.5, SMALL: 1, MEDIUM: 1 },
  ...{ LARGE: 2, HUGE: 3, GARGANTUAN: 4 },
};

/** "Aberración Grande", or "Enjambre Mediano de bestias Diminutas". */
export function kindOf({
  type,
  sizes,
  swarmOf,
}: Pick<MonsterView, 'type' | 'sizes' | 'swarmOf'>): string {
  const { one, many, feminine } = TYPES[type];
  const which = feminine ? 1 : 0;
  if (swarmOf) {
    return `Enjambre ${SIZES[sizes[0]][0]} de ${many.toLowerCase()} ${SIZES[swarmOf][which]}s`;
  }
  return `${one} ${sizes.map((size) => SIZES[size][which]).join(' o ')}`;
}

/** The whole line under the name of a monster. */
export function descriptionOf(monster: MonsterView): string {
  const { tags, alignment } = monster;
  return `${kindOf(monster)}${tags && ` (${tags})`}${alignment && `, ${alignment}`}`;
}

/** "10 (5900 PX, o 7200 en su guarida; bonificador por competencia +4)". */
export function challengeOf({
  challenge,
  experience,
  experienceInLair,
  proficiency,
}: MonsterView): string {
  const lair = experienceInLair ? `, o ${thousands(experienceInLair)} en su guarida` : '';
  return `${challenge} (${thousands(experience)} PX${lair}; bonificador por competencia ${signed(proficiency)})`;
}

/** How often it can be done: "2/día", "Recarga 5–6"... */
export function usesOf({ per, times, timesInLair, from = 6 }: UsesView): string {
  switch (per) {
    case 'DAY':
      return `${times}/día${timesInLair ? `, o ${timesInLair}/día en su guarida` : ''}`;
    case 'RECHARGE':
      return `Recarga ${from < 6 ? `${from}–6` : 6}`;
    case 'REST':
      return times > 1 ? `${times} veces por descanso` : 'Recarga tras un descanso';
  }
}

export const titleOf = ({ name, uses }: FeatureView): string =>
  uses ? `${name} (${usesOf(uses)})` : name;

export function legendaryOf({ legendary }: MonsterView): string {
  if (!legendary) {
    return '';
  }
  const { times, timesInLair } = legendary;
  const lair = timesInLair > times ? ` (${timesInLair} en su guarida)` : '';
  return `Tiene ${times}${lair} entre uno de sus turnos y el siguiente. Usa cada una justo después del turno de otra criatura.`;
}

export const ABILITIES: readonly [keyof AbilitiesView, string, string][] = [
  ['strength', 'Fue', 'Fuerza'],
  ['dexterity', 'Des', 'Destreza'],
  ['constitution', 'Con', 'Constitución'],
  ['intelligence', 'Int', 'Inteligencia'],
  ['wisdom', 'Sab', 'Sabiduría'],
  ['charisma', 'Car', 'Carisma'],
];

export const DETAILS: readonly [keyof DetailsView, string][] = [
  ['skills', 'Habilidades'],
  ['vulnerabilities', 'Vulnerabilidades'],
  ['resistances', 'Resistencias'],
  ['immunities', 'Inmunidades'],
  ['gear', 'Equipo'],
  ['senses', 'Sentidos'],
  ['languages', 'Idiomas'],
];

export type Section = 'traits' | 'actions' | 'bonusActions' | 'reactions' | 'legendaryActions';

export const SECTIONS: readonly [Section, string][] = [
  ['traits', 'Atributos'],
  ['actions', 'Acciones'],
  ['bonusActions', 'Acciones adicionales'],
  ['reactions', 'Reacciones'],
  ['legendaryActions', 'Acciones legendarias'],
];

export const SCHOOLS: Record<SpellSchool, string> = {
  ABJURATION: 'Abjuración',
  DIVINATION: 'Adivinación',
  CONJURATION: 'Conjuración',
  ENCHANTMENT: 'Encantamiento',
  EVOCATION: 'Evocación',
  ILLUSION: 'Ilusionismo',
  NECROMANCY: 'Nigromancia',
  TRANSMUTATION: 'Transmutación',
};

export const CLASSES: Record<CharacterClass, string> = {
  BARD: 'Bardo',
  WARLOCK: 'Brujo',
  CLERIC: 'Clérigo',
  DRUID: 'Druida',
  RANGER: 'Explorador',
  SORCERER: 'Hechicero',
  WIZARD: 'Mago',
  PALADIN: 'Paladín',
};

export const EQUIPMENT: Record<EquipmentCategory, string> = {
  SIMPLE_MELEE: 'Arma cuerpo a cuerpo sencilla',
  SIMPLE_RANGED: 'Arma a distancia sencilla',
  MARTIAL_MELEE: 'Arma cuerpo a cuerpo marcial',
  MARTIAL_RANGED: 'Arma a distancia marcial',
  LIGHT_ARMOR: 'Armadura ligera',
  MEDIUM_ARMOR: 'Armadura media',
  HEAVY_ARMOR: 'Armadura pesada',
  SHIELD: 'Escudo',
  ARTISAN_TOOL: 'Herramientas de artesano',
  OTHER_TOOL: 'Herramientas',
  GEAR: 'Equipo de aventureros',
};

export const FACTS: readonly [keyof FactsView, string][] = [
  ['damage', 'Daño'],
  ['properties', 'Propiedades'],
  ['mastery', 'Maestría'],
  ['armorClass', 'Clase de armadura'],
  ['strength', 'Fuerza'],
  ['stealth', 'Sigilo'],
  ['donning', 'Ponérsela'],
  ['ability', 'Característica'],
  ['use', 'Utilizar'],
  ['craft', 'Fabricar'],
  ['variants', 'Variantes'],
];

export const ITEMS: Record<MagicItemCategory, string> = {
  RING: 'Anillo',
  WEAPON: 'Arma',
  ARMOR: 'Armadura',
  STAFF: 'Bastón',
  WONDROUS: 'Objeto maravilloso',
  SCROLL: 'Pergamino',
  POTION: 'Poción',
  ROD: 'Vara',
  WAND: 'Varita',
};

export const RARITIES: Record<Rarity, string> = {
  COMMON: 'Común',
  UNCOMMON: 'Infrecuente',
  RARE: 'Raro',
  VERY_RARE: 'Muy raro',
  LEGENDARY: 'Legendario',
  ARTIFACT: 'Artefacto',
  VARIES: 'Rareza variable',
};

export const FAMILIES: Record<RuleFamily, string> = {
  CONDITION: 'Estados',
  ACTION: 'Acciones',
  GLOSSARY: 'Glosario',
  PLAY: 'Cómo jugar',
  WEAPON: 'Armas y armaduras',
  DANGER: 'Peligros y trampas',
  MAGIC: 'Objetos mágicos',
  PRICE: 'Precios y servicios',
};

export const levelOf = (level: number): string => (level ? `Nivel ${level}` : 'Truco');

/** "Evocación de nivel 3", or "Truco de evocación". */
export const spellKind = (level: number, school: SpellSchool): string =>
  level ? `${SCHOOLS[school]} de nivel ${level}` : `Truco de ${SCHOOLS[school].toLowerCase()}`;

/** What an entry is, in a few words, for under its name. */
export function subtitleOf(entry: EntryView): string {
  const { monster, spell, equipment, magicItem, rule } = entry;
  if (monster) {
    return descriptionOf(monster);
  }
  if (spell) {
    const classes = spell.classes.map((each) => CLASSES[each].toLowerCase()).join(', ');
    return `${spellKind(spell.level, spell.school)} (${classes})`;
  }
  if (equipment) {
    return EQUIPMENT[equipment.category];
  }
  if (magicItem) {
    const { category, only, rarity, rarities, attunement } = magicItem;
    const what = `${ITEMS[category]}${only ? ` (${only})` : ''}`;
    return `${what}, ${rarities ?? RARITIES[rarity].toLowerCase()}${attunement ? ` (${attunement})` : ''}`;
  }
  if (rule) {
    return familyOf(rule.family, rule.group);
  }
  return entry.feat
    ? FEATS[entry.feat.category]
    : (OPTIONS.find(({ kind }) => kind === entry.kind)?.one ?? '');
}

/** The group says more than the family: "Estado", "Veneno", "Daño y curación"... */
export const familyOf = (family: RuleFamily, group?: string): string =>
  group ? group[0].toUpperCase() + group.slice(1) : FAMILIES[family];

/** Where the kinds of entries are in the campaign. */
export const PATHS: Record<EntryKind, string> = {
  MONSTER: 'bestiario',
  SPELL: 'conjuros',
  EQUIPMENT: 'equipo',
  MAGIC_ITEM: 'equipo',
  RULE: 'reglas',
  ...{
    CLASS: 'clases',
    SUBCLASS: 'clases',
    SPECIES: 'clases',
    BACKGROUND: 'clases',
    FEAT: 'clases',
  },
};

/** What a character is made of, in the order in which somebody chooses it. */
export const OPTIONS: readonly { kind: EntryKind; one: string; many: string }[] = [
  { kind: 'CLASS', one: 'Clase', many: 'Clases' },
  { kind: 'SUBCLASS', one: 'Subclase', many: 'Subclases' },
  { kind: 'SPECIES', one: 'Especie', many: 'Especies' },
  { kind: 'BACKGROUND', one: 'Trasfondo', many: 'Trasfondos' },
  { kind: 'FEAT', one: 'Dote', many: 'Dotes' },
];

export const FEATS: Record<FeatCategory, string> = {
  ORIGIN: 'Dote de origen',
  GENERAL: 'Dote general',
  FIGHTING_STYLE: 'Estilo de combate',
  EPIC_BOON: 'Don épico',
};

/** Its page in a campaign. */
export const wayTo = (
  campaign: string,
  { id, kind }: { id: string; kind: EntryKind },
): string[] => ['/campanas', campaign, PATHS[kind], id];

const NUMBER = new Intl.NumberFormat('es', { useGrouping: 'always' } as object);

/** 18.000, as people write it, also when it only has four figures. */
export const thousands = (number: number): string => NUMBER.format(number);

/** With its sign always, and a real minus. */
export const signed = (number: number): string => `${number < 0 ? '−' : '+'}${Math.abs(number)}`;

export const modifier = (score: number): number => Math.floor((score - 10) / 2);

/** The weakest monsters have a fraction. */
export const valueOf = (challenge: string): number => {
  const [one, other = 1] = challenge.split('/').map(Number);
  return one / other;
};
