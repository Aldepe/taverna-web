import {
  AbilityView,
  AttackView,
  CheckView,
  ClassLevelsView,
  DecisionView,
  DefenceView,
  HeroNumbersView,
  MoveView,
  NumberView,
  Payment,
  PurseView,
  ResourceView,
  RollKind,
  SenseView,
  ShareView,
  SkillView,
} from '../api/models';
import { ABILITIES, signed } from '../catalogue/words';

/** The names of the Spanish books for what there is in a sheet. The server only knows them by their keys. */

export type AbilityKey = AbilityView['ability'];
export type SkillKey = SkillView['skill'];
export type Choosing = DecisionView['of'];

export const ABILITY_KEYS = ABILITIES.map(([key]) => key.toUpperCase()) as AbilityKey[];

/** Its name, and the three letters that stand for it. */
export const ABILITY_NAMES = Object.fromEntries(
  ABILITIES.map(([key, short, name]) => [key.toUpperCase(), { short, name }]),
) as Record<AbilityKey, { short: string; name: string }>;

/** From its name in Spanish or in English, however it is written. */
export const abilityCalled = (name: string): AbilityKey | undefined =>
  ABILITY_KEYS.find(
    (key) =>
      key === name.toUpperCase() || ABILITY_NAMES[key].name.toLowerCase() === name.toLowerCase(),
  );

export const SKILL_NAMES: Record<SkillKey, string> = {
  ACROBATICS: 'Acrobacias',
  ATHLETICS: 'Atletismo',
  ARCANA: 'Conocimiento arcano',
  DECEPTION: 'Engaño',
  HISTORY: 'Historia',
  PERFORMANCE: 'Interpretación',
  INTIMIDATION: 'Intimidación',
  INVESTIGATION: 'Investigación',
  SLEIGHT_OF_HAND: 'Juego de manos',
  MEDICINE: 'Medicina',
  NATURE: 'Naturaleza',
  PERCEPTION: 'Percepción',
  INSIGHT: 'Perspicacia',
  PERSUASION: 'Persuasión',
  RELIGION: 'Religión',
  STEALTH: 'Sigilo',
  SURVIVAL: 'Supervivencia',
  ANIMAL_HANDLING: 'Trato con animales',
};

export const SKILL_KEYS = Object.keys(SKILL_NAMES) as SkillKey[];

/** Besides the common one, which everybody speaks. The second ones are the unusual ones. */
export const LANGUAGES: readonly string[][] = [
  [
    ...['Dracónico', 'Elfo', 'Enano', 'Gigante', 'Gnomo', 'Goblin', 'Lengua de signos común'],
    ...['Mediano', 'Orco'],
  ],
  [
    ...['Abisal', 'Celestial', 'Druídico', 'Habla de las profundidades', 'Infernal'],
    ...['Infracomún', 'Jerga de ladrones', 'Primordial', 'Silvano'],
  ],
];

/** The kinds of weapons and of armour that somebody can know how to use. */
export const TRAINING: Readonly<Record<string, string>> = {
  SIMPLE: 'sencillas',
  MARTIAL: 'marciales',
  LIGHT_MARTIAL: 'marciales ligeras',
  LIGHT_OR_FINESSE_MARTIAL: 'marciales ligeras o sutiles',
  LIGHT: 'ligeras',
  MEDIUM: 'medias',
  HEAVY: 'pesadas',
  SHIELD: 'escudos',
};

export const PROPERTIES: Record<AttackView['properties'][number], string> = {
  AMMUNITION: 'Munición',
  FINESSE: 'Sutil',
  HEAVY: 'Pesada',
  LIGHT: 'Ligera',
  LOADING: 'Recarga',
  REACH: 'Gran alcance',
  THROWN: 'Arrojadiza',
  TWO_HANDED: 'A dos manos',
  VERSATILE: 'Versátil',
};

const SENSES: Record<SenseView['sense'], string> = {
  DARKVISION: 'Visión en la oscuridad',
  BLINDSIGHT: 'Vista ciega',
  TREMORSENSE: 'Sentido de la vibración',
  TRUESIGHT: 'Visión verdadera',
};

const WAYS: Record<MoveView['way'], string> = {
  CLIMB: 'trepando',
  SWIM: 'nadando',
  FLY: 'volando',
  BURROW: 'excavando',
};

const DEGREES: Record<DefenceView['degree'], string> = {
  VULNERABILITY: 'Vulnerable a',
  RESISTANCE: 'Resiste',
  IMMUNITY: 'Inmune a',
};

const LIST = new Intl.ListFormat('es');
const NUMBER = new Intl.NumberFormat('es', { maximumFractionDigits: 2 });

export const listed = (words: readonly string[]): string => LIST.format(words);

/** "7,5", as people write it. */
export const written = (number: number): string => NUMBER.format(number).replace('-', '−');

export const metres = (distance: number): string => `${written(distance)} m`;

export const kilos = (weight: number): string => `${written(weight)} kg`;

/** "Paladín 5", or "Paladín 3, Brujo 2". */
export const classesOf = (classes: readonly ClassLevelsView[]): string =>
  classes.map(({ name, level }) => `${name} ${level}`).join(', ');

/** The same with the subclass, for whoever can see all of the sheet. */
export const lineOf = (classes: readonly ClassLevelsView[]): string =>
  classes
    .map(({ name, level, subclass }) => `${name} ${level}${subclass ? `, ${subclass}` : ''}`)
    .join(' · ');

export const sensesOf = ({ senses }: HeroNumbersView): string[] =>
  senses.map(({ sense, metres: far }) => `${SENSES[sense]} ${metres(far)}`);

export const movesOf = ({ moves }: HeroNumbersView): string[] =>
  moves.map(({ way, metres: far }) => `${metres(far)} ${WAYS[way]}`);

export const defencesOf = ({ defences }: HeroNumbersView): string[] =>
  defences.map(({ degree, against }) => `${DEGREES[degree]} ${listed(against)}`);

/** When something that is spent comes back. */
export function comebackOf({ comeback, shortly }: ResourceView): string {
  if (comeback === 'SHORT') {
    return 'Vuelve con un descanso corto';
  }
  return shortly
    ? `Con un descanso corto vuelve${shortly > 1 ? `n ${shortly}` : ' 1'}`
    : 'Vuelve con un descanso largo';
}

/** What is added to the dice, with its sign, or nothing at all when it is a zero. */
export const plus = (bonus: number): string =>
  bonus ? ` ${bonus < 0 ? '−' : '+'} ${Math.abs(bonus)}` : '';

/** Where each part of a number comes from. */
export function shareOf({ of, name = '' }: ShareView): string {
  switch (of) {
    case 'BASE':
      return 'De partida';
    case 'ABILITY':
      return ABILITY_NAMES[name as AbilityKey]?.name ?? name;
    case 'PROFICIENCY':
      return 'Competencia';
    case 'EXHAUSTION':
      return 'Cansancio';
    case 'BEAST':
      return name || 'El animal';
    case 'BY_HAND':
      return name || 'Puesto a mano';
    default:
      return name;
  }
}

/** Whoever knows how to do something twice as well has two dots. */
export const GRADES: Record<NonNullable<CheckView['grade']>, string> = {
  HALF: 'media competencia',
  PROFICIENT: 'competente',
  EXPERT: 'pericia',
};

export const totalOf = ({ total }: NumberView): string => signed(total);

const KINDS: Partial<Record<RollKind, string>> = {
  INITIATIVE: 'Iniciativa',
  DEATH: 'Salvación contra la muerte',
  HIT_DIE: 'Dado de golpe',
  DAMAGE: 'Daño',
  HEALING: 'Curación',
  TEMPORARY: 'Puntos temporales',
  ATTACK: 'Ataque',
  FREE: 'Una tirada',
  EFFECT: 'Una tirada',
};

/** What somebody has rolled for: "Percepción", "Salvación de Destreza", "Espada larga"... */
export function whatFor(kind: RollKind, key = '', label = ''): string {
  switch (kind) {
    case 'ABILITY':
      return label || ABILITY_NAMES[key as AbilityKey]?.name || 'Prueba';
    case 'SAVE':
      return label || `Salvación de ${ABILITY_NAMES[key as AbilityKey]?.name ?? key}`;
    case 'SKILL':
      return label || SKILL_NAMES[key as SkillKey] || 'Prueba';
    default:
      return label || KINDS[kind]!;
  }
}

interface Coin {
  coin: keyof PurseView;
  name: string;
  many: string;
  isUnusual?: boolean;
}

export const COINS: readonly Coin[] = [
  { coin: 'platinum', name: 'ppt', many: 'Piezas de platino', isUnusual: true },
  { coin: 'gold', name: 'po', many: 'Piezas de oro' },
  { coin: 'electrum', name: 'pe', many: 'Piezas de electro', isUnusual: true },
  { coin: 'silver', name: 'pp', many: 'Piezas de plata' },
  { coin: 'copper', name: 'pc', many: 'Piezas de cobre' },
];

/** What the books put together as only one tool, and has to be told apart to know how to use it. */
export const TOOLS_APART: Readonly<Record<string, readonly string[]>> = {
  GAME: ['Ajedrez dragón', 'Apuesta de los tres dragones', 'Dados', 'Naipes'],
  INSTRUMENT: [
    ...['Chirimía', 'Cuerno', 'Dulcémele', 'Flauta', 'Flauta de pan', 'Gaita', 'Laúd', 'Lira'],
    ...['Tambor', 'Viola'],
  ],
  VEHICLE: ['Vehículos terrestres', 'Vehículos acuáticos'],
};

export const EMPTY_PURSE: PurseView = { platinum: 0, gold: 0, electrum: 0, silver: 0, copper: 0 };

/** The lines about who they are, in the order in which people tell them. */
export const BIOGRAPHY: readonly { line: string; name: string; hint: string; long?: boolean }[] = [
  { line: 'ALIGNMENT', name: 'Alineamiento', hint: 'Legal bueno' },
  { line: 'FAITH', name: 'Fe', hint: 'A quién reza' },
  { line: 'AGE', name: 'Edad', hint: '32 años' },
  { line: 'HEIGHT', name: 'Altura', hint: '1,80 m' },
  { line: 'WEIGHT', name: 'Peso', hint: '85 kg' },
  { line: 'EYES', name: 'Ojos', hint: 'Verdes' },
  { line: 'SKIN', name: 'Piel', hint: 'Morena' },
  { line: 'HAIR', name: 'Pelo', hint: 'Negro' },
  { line: 'APPEARANCE', name: 'Aspecto', hint: 'Cicatrices, ropa, gestos…', long: true },
  { line: 'PERSONALITY', name: 'Personalidad', hint: 'Cómo se porta con los demás', long: true },
  { line: 'IDEALS', name: 'Ideales', hint: 'En qué cree', long: true },
  { line: 'BONDS', name: 'Vínculos', hint: 'Quién o qué le importa', long: true },
  { line: 'FLAWS', name: 'Defectos', hint: 'Qué le puede salir mal', long: true },
  { line: 'STORY', name: 'Historia', hint: 'De dónde viene', long: true },
  { line: 'NOTES', name: 'Apuntes', hint: 'Lo que no quieras olvidar', long: true },
];

export const PAYMENTS: Record<Payment, string> = {
  SLOT: 'Con un espacio',
  PACT_SLOT: 'Con un espacio de pacto',
  FREE: 'Sin gastar espacio',
  NOTHING: 'Sin apuntarlo',
};
