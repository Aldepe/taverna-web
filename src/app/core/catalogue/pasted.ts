import {
  BackgroundView,
  FeatCategory,
  FeatView,
  MagicItemCategory,
  MagicItemView,
  Rarity,
  SpeciesView,
  SpellSchool,
  SpellView,
  SubclassView,
  TraitView,
} from '../api/models';
import { abilityCalled, AbilityKey, SKILL_NAMES, SkillKey } from '../heroes/words';
import { CharacterClass, CLASSES, ITEMS, RARITIES, SCHOOLS } from './words';

/**
 * What somebody copies from their own book, or from a page of the web, cut into what Taverna needs: the features with
 * their levels, the facts of a spell... It understands the Spanish and the English books, and the ones of 2024 and of
 * 2014. What it does not understand stays in the text, so nothing is lost.
 */

/** A name with something under it, or a paragraph. */
interface Block {
  head: boolean;
  text: string;
  level?: number;
}

type Fact = readonly [name: RegExp, take: (value: string) => void];

const LONGEST_HEAD = 60;
const MOST_WORDS = 8;
/** How wide the column of a book can be. With other lines, each one is a paragraph. */
const [NARROWEST, WIDEST] = [45, 130];

const LEVEL_FIRST = /^(?:nivel|level)\s+(\d{1,2})\s*[:.–—-]+\s*(\S.*)$/i;
const LEVEL_ORDINAL = /^(\d{1,2})(?:st|nd|rd|th)[- ]level\s*[:.–—-]+\s*(\S.*)$/i;
const LEVEL_LAST =
  /^(\S.{1,58}?)\s*[([](?:rasgo\s+)?(?:de\s+)?(?:nivel|level)\s+(\d{1,2})[^)\]]*[)\]]$/i;
/** The line under a name: "Rasgo de nivel 3 de la Marea", "3rd-level Tide feature". */
const LEVEL_UNDER =
  /^(?:(?:rasgo|aptitud|habilidad)\s+(?:\p{L}+\s+)*?de\s+nivel\s+(\d{1,2})\b.*|(\d{1,2})(?:st|nd|rd|th)[- ]level\b.{0,50}\bfeature|(?:nivel|level)\s+(\d{1,2}))$/iu;
const LEVEL_IN_TEXT =
  /(?:nivel|level)\s+(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)[- ]level\b|\b(\d{1,2})\.?[ºo°]?\s+nivel\b/i;
/** How the older books begin the text of a feature. */
const OPENS_WITH_LEVEL =
  /^(?:starting|beginning|at|when|by|a partir|al|cuando|desde|en)\b.{0,60}?\b(?:nivel|level)\b/i;
const MARKDOWN = /^#{1,6}\s+(.+?)\s*#*$/;
const BULLET = /^[•·▪◦‣*–-]\s+/;
const ENDS = /[.!?…:»”"')\]]$/;
const RUN_IN =
  /^(?:\*{1,3})?([\p{Lu}¡¿][^.:!?*]{1,58}?)(?:[.:]\*{0,3}|\*{1,3}[.:])\s+(\S[\s\S]*)$/u;
const HIGHER = new RegExp(
  '^(con un espacio de conjuro de nivel superior|a niveles superiores|mejora de truco|' +
    'using a higher-level spell slot|at higher levels|cantrip upgrade)[.:]\\s*',
  'i',
);

/** What the books write before a value, always at the beginning of a line. */
const FACTS = [
  'tiempo de lanzamiento|alcance|componentes?|duración|clases',
  'casting time|range|components?|duration|classes',
  'tipo de criatura|tamaño|velocidad|creature type|size|speed',
  'puntuaci(?:ón|ones) de característica|dote|competencias? (?:en|con) (?:las )?\\p{L}+|equipo',
  'ability scores?|feat|(?:skill|tool) proficienc(?:y|ies)|equipment',
  'requisitos?|prerequisites?',
].join('|');
const FACT = new RegExp(`^\\*{0,3}(${FACTS})\\*{0,3}[:.]\\*{0,3}\\s+(\\S.*)$`, 'iu');
const SEVERAL = new RegExp(`\\s+(?=\\*{0,3}(?:${FACTS})\\*{0,3}:\\*{0,3}\\s)`, 'iu');

const lower = (text: string) => text.toLocaleLowerCase('es');
const first = (text: string) => text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
/** Some books write the names in capitals. */
const asName = (text: string): string => {
  const name = text.replace(/[*_]+/g, '').replace(/[\s.:]+$/, '');
  return name.length > 3 && name === name.toLocaleUpperCase('es') ? first(lower(name)) : name;
};

function linesOf(text: string): string[] {
  return (
    text
      .replace(/\r\n?/g, '\n')
      .replace(/\u00ad/g, '')
      .replace(/[\u00a0\u2009\u202f\t]/g, ' ')
      // A word that the column has cut.
      .replace(/(\p{Ll})-\n\s*(\p{Ll}+)[^\S\n]?/gu, '$1$2\n')
      .split('\n')
      .map((line) => line.replace(/ {2,}/g, ' ').trim())
  );
}

const looksLikeAName = (line: string): boolean =>
  line.length <= LONGEST_HEAD &&
  /^[\p{Lu}¡¿]/u.test(line) &&
  !/[.,;:]$/.test(line) &&
  line.split(' ').length <= MOST_WORDS;

function levelIn(line: string): { text: string; level: number } | undefined {
  const before = LEVEL_FIRST.exec(line) ?? LEVEL_ORDINAL.exec(line);
  if (before && before[2].length <= LONGEST_HEAD) {
    return { level: Number(before[1]), text: before[2] };
  }
  const after = LEVEL_LAST.exec(line);
  return after ? { level: Number(after[2]), text: after[1] } : undefined;
}

/** Puts the lines together again in paragraphs, and finds the names that are over them. */
function blocksOf(text: string): Block[] {
  const lines = linesOf(text);
  const width = Math.max(...lines.map(({ length }) => length));
  const isAColumn = width >= NARROWEST && width <= WIDEST;
  const blocks: Block[] = [];
  let paragraph = '';
  const flush = () => {
    if (paragraph) {
      blocks.push({ head: false, text: paragraph });
      paragraph = '';
    }
  };
  lines.forEach((line, i) => {
    if (!line) {
      flush();
      return;
    }
    const marked = MARKDOWN.exec(line)?.[1];
    const bare = (marked ?? line).replace(/^\*{1,3}(.+?)\*{1,3}$/, '$1');
    const levelled = levelIn(bare);
    const under = LEVEL_UNDER.exec(bare.replace(/[*_]/g, ''));
    if (under && !paragraph && blocks.at(-1)?.head) {
      blocks.at(-1)!.level = Number(under[1] ?? under[2] ?? under[3]);
    } else if (levelled) {
      flush();
      blocks.push({ head: true, text: asName(levelled.text), level: levelled.level });
    } else if (marked !== undefined) {
      flush();
      blocks.push({ head: true, text: asName(bare) });
    } else if (line.startsWith('|')) {
      const isGoingOn = paragraph.startsWith('|');
      if (!isGoingOn) {
        flush();
      }
      paragraph += (isGoingOn ? '\n' : '') + line;
    } else if (BULLET.test(line) && !/^\*{1,3}\S/.test(line)) {
      flush();
      paragraph = `- ${line.replace(BULLET, '')}`;
    } else if (FACT.test(line)) {
      flush();
      paragraph = line;
      const next = lines[i + 1] ?? '';
      if ((!isAColumn || line.length < width * 0.78) && !/^\p{Ll}/u.test(next)) {
        flush();
      }
    } else if (!paragraph && looksLikeAName(bare) && (!isAColumn || line.length < width * 0.75)) {
      const next = lines.slice(i + 1).find((each) => each);
      // The last line has nothing under it, so it is not the name of anything.
      if (next === undefined) {
        paragraph = line;
      } else {
        blocks.push({ head: true, text: asName(bare) });
      }
    } else {
      paragraph += (paragraph && !paragraph.endsWith('\n') ? ' ' : '') + line;
      const next = lines[i + 1] ?? '';
      const isShort = !isAColumn || line.length < width * 0.78;
      if (isShort && ENDS.test(line) && /^[\p{Lu}¡¿•*#|\d-]/u.test(next)) {
        flush();
      }
    }
  });
  flush();
  return listsTogether(blocks);
}

/** The lines of a list are one paragraph in Markdown. */
function listsTogether(blocks: readonly Block[]): Block[] {
  return blocks.reduce<Block[]>((all, block) => {
    const last = all.at(-1);
    const isAnother = !block.head && block.text.startsWith('- ') && last && !last.head;
    if (isAnother && /(^|\n)- [^\n]*$/.test(last.text)) {
      last.text += `\n${block.text}`;
      return all;
    }
    return [...all, { ...block }];
  }, []);
}

/** After "you get these benefits:", each paragraph begins with its name. */
function textOf(blocks: readonly Block[]): string {
  let isAList = false;
  return blocks
    .map(({ head, text }) => {
      if (head) {
        return `**${text}**`;
      }
      const higher = HIGHER.exec(text);
      if (higher) {
        return `**${higher[1]}.** ${text.slice(higher[0].length)}`;
      }
      const run = isAList && !text.startsWith('- ') ? RUN_IN.exec(text) : undefined;
      isAList ||= text.endsWith(':');
      return run ? `**${run[1]}.** ${run[2]}` : text;
    })
    .join('\n\n');
}

const keys = () => {
  const used = new Map<string, number>();
  return (name: string): string => {
    const plain = lower(name)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    const key = plain || 'rasgo';
    const times = (used.get(key) ?? 0) + 1;
    used.set(key, times);
    return times > 1 ? `${key}-${times}` : key;
  };
};

/** The keys say which feature somebody has chosen something in, so there cannot be two the same. */
export function withKeys<T extends { name: string }>(
  features: readonly T[],
): (T & { key: string })[] {
  const keyOf = keys();
  return features.map((feature) => ({ ...feature, key: keyOf(feature.name) }));
}

function levelTold(text: string): number | undefined {
  const found = LEVEL_IN_TEXT.exec(text.slice(0, 220));
  const level = Number(found?.[1] ?? found?.[2] ?? found?.[3]);
  return level >= 1 && level <= 20 ? level : undefined;
}

/** A subclass: what it is, and what it gives in each level. */
export function subclassIn(pasted: string): { name?: string; sheet: Omit<SubclassView, 'class'> } {
  const blocks = blocksOf(pasted);
  const name = blocks[0]?.head && blocks[0].level === undefined ? blocks.shift()!.text : undefined;
  const saysLevels = blocks.some(({ level }) => level !== undefined);
  // Some of them have their level under the name, and others only in their first words.
  const isAFeature = ({ head, level }: Block, i: number) =>
    head &&
    (level !== undefined || !saysLevels || OPENS_WITH_LEVEL.test(blocks[i + 1]?.text ?? ''));
  const start = blocks.findIndex(isAFeature);
  const intro = start < 0 ? blocks : blocks.slice(0, start);
  const features: { name: string; level: number; text: string }[] = [];
  let inside: Block[] = [];
  const close = () => {
    const last = features.at(-1);
    if (last) {
      last.text = textOf(inside);
      last.level ||= levelTold(last.text) ?? features.at(-2)?.level ?? 3;
    }
    inside = [];
  };
  for (const [i, block] of blocks.entries()) {
    if (start < 0 || i < start) {
      continue;
    }
    if (isAFeature(block, i)) {
      close();
      features.push({ name: block.text, level: block.level ?? 0, text: '' });
    } else {
      inside.push(block);
    }
  }
  close();
  return { name, sheet: { text: textOf(intro), features: inOrder(features) } };
}

const inOrder = (features: { name: string; level: number; text: string }[]): TraitView[] =>
  withKeys(features.sort((one, other) => one.level - other.level));

/** Takes what has a name and a value, and gives back the rest. */
function factsOf(blocks: readonly Block[], facts: readonly Fact[]): Block[] {
  return blocks.flatMap((block) => {
    if (block.head) {
      return [block];
    }
    // In a book each fact is in its line, but a copy can put all of them together.
    const rest = block.text.split(SEVERAL).filter((part) => {
      const [, name = '', value = ''] = FACT.exec(part.trim()) ?? [];
      const fact = name && facts.find(([is]) => is.test(name));
      if (fact) {
        fact[1](value.trim());
      }
      return !fact;
    });
    return rest.length ? [{ ...block, text: rest.join(' ') }] : [];
  });
}

/** What is under a name, or after one that is in the same line. */
function traitsOf(blocks: readonly Block[], before: string): { name: string; text: string }[] {
  const traits: { name: string; inside: Block[] }[] = [];
  for (const block of blocks) {
    const run = block.head ? undefined : RUN_IN.exec(block.text);
    if (block.head) {
      traits.push({ name: block.text, inside: [] });
    } else if (run && run[1].split(' ').length <= 6) {
      traits.push({ name: asName(run[1]), inside: [{ head: false, text: run[2] }] });
    } else {
      if (!traits.length) {
        traits.push({ name: before, inside: [] });
      }
      traits.at(-1)!.inside.push(block);
    }
  }
  return traits.map(({ name, inside }) => ({ name, text: textOf(inside) }));
}

const nameOf = (blocks: Block[]): string | undefined =>
  blocks[0]?.head ? blocks.shift()!.text : undefined;

export function speciesIn(pasted: string): { name?: string; sheet: Omit<SpeciesView, 'emblem'> } {
  const blocks = blocksOf(pasted);
  const name = nameOf(blocks);
  const sheet: Omit<SpeciesView, 'emblem'> = {
    ...{ creatureType: 'Humanoide', size: 'Mediano', speed: 9, sizes: ['MEDIUM'], features: [] },
  };
  const rest = factsOf(blocks, [
    [
      /^(tipo de criatura|creature type)$/i,
      (value) => (sheet.creatureType = value.replace(/\.$/, '')),
    ],
    [
      /^(tamaño|size)$/i,
      (value) => {
        sheet.size = value.replace(/\.$/, '');
        const isSmall = /peque|small/i.test(value);
        const isMedium = /median|medium/i.test(value) || !isSmall;
        sheet.sizes = [
          ...(isMedium ? ['MEDIUM' as const] : []),
          ...(isSmall ? ['SMALL' as const] : []),
        ];
      },
    ],
    [/^(velocidad|speed)$/i, (value) => (sheet.speed = metresIn(value) ?? 9)],
  ]);
  const traits = traitsOf(rest, 'Cómo son').map((trait) => ({ ...trait, level: 1 }));
  return { name, sheet: { ...sheet, features: withKeys(traits) } };
}

/** The English books count in feet, and five of them are a metre and a half. */
function metresIn(text: string): number | undefined {
  const metres = /([\d,.]+)\s*m\b/i.exec(text)?.[1];
  const feet = /(\d+)\s*(?:ft|feet|pies)/i.exec(text)?.[1];
  return metres ? Number(metres.replace(',', '.')) : feet ? (Number(feet) / 5) * 1.5 : undefined;
}

const SKILLS = Object.entries(SKILL_NAMES).map(
  ([key, name]) => [key as SkillKey, [lower(name), lower(key.replaceAll('_', ' '))]] as const,
);

export const skillsIn = (text: string): SkillKey[] =>
  SKILLS.filter(([, names]) => names.some((name) => lower(text).includes(name))).map(
    ([key]) => key,
  );

const abilitiesIn = (text: string): AbilityKey[] =>
  text.split(/[,\s]+/).flatMap((word) => abilityCalled(word.replace(/\W+$/, '')) ?? []);

export function backgroundIn(pasted: string): {
  name?: string;
  /** Its name, because the feat is another entry. */
  feat?: string;
  sheet: Omit<BackgroundView, 'emblem'>;
} {
  const blocks = blocksOf(pasted);
  const name = nameOf(blocks);
  let feat: string | undefined;
  const sheet: Omit<BackgroundView, 'emblem'> = {
    ...{ abilities: [], skills: [], tools: '', equipment: '', kits: [], features: [] },
  };
  const rest = factsOf(blocks, [
    [
      /^(puntuación|puntuaciones|ability scores?)/i,
      (value) => (sheet.abilities = abilitiesIn(value)),
    ],
    [/^(dote|feat)$/i, (value) => (feat = value.replace(/\s*\(.*$/, '').replace(/\.$/, ''))],
    [
      /^(competencias? (?:en|con) (?:las )?habilidades|skill proficienc)/i,
      (value) => (sheet.skills = skillsIn(value)),
    ],
    [
      /^(competencias? con (?:las )?herramientas|tool proficienc)/i,
      (value) => (sheet.tools = value.replace(/\.$/, '')),
    ],
    [/^(equipo|equipment)$/i, (value) => (sheet.equipment = value)],
  ]);
  const traits = traitsOf(rest, 'Quién era').map((trait) => ({
    ...trait,
    name: trait.name.replace(/^(?:rasgo|feature)[:.]?\s+/i, ''),
    level: 1,
  }));
  return { name, feat, sheet: { ...sheet, features: withKeys(traits) } };
}

const FEAT_KINDS: readonly [RegExp, FeatCategory][] = [
  [/dote de origen|origin feat/i, 'ORIGIN'],
  [/dote de (?:estilo de )?combate|estilo de combate|fighting style/i, 'FIGHTING_STYLE'],
  [/don épico|epic boon/i, 'EPIC_BOON'],
  [/dote general|general feat/i, 'GENERAL'],
];

export function featIn(pasted: string): { name?: string; sheet: Omit<FeatView, 'emblem'> } {
  const blocks = blocksOf(pasted);
  const name = nameOf(blocks);
  const sheet: Omit<FeatView, 'emblem'> = {
    ...{ category: 'GENERAL', repeatable: false, requirements: '', text: '' },
  };
  const rest = blocks.filter(({ text }, i) => {
    const kind = i < 2 && text.length < 160 && FEAT_KINDS.find(([words]) => words.test(text));
    if (kind) {
      sheet.category = kind[1];
      sheet.requirements =
        /(?:requisitos?|prerequisites?):?\s*([^)]+)/i.exec(text)?.[1].trim() ?? '';
    }
    return !kind;
  });
  const left = factsOf(rest, [
    [/^(requisitos?|prerequisites?)$/i, (value) => (sheet.requirements = value.replace(/\.$/, ''))],
  ]);
  const text = textOf(left);
  return { name, sheet: { ...sheet, text, repeatable: /\b(repetible|repeatable)\b/i.test(text) } };
}

const ENGLISH_SCHOOLS = Object.keys(SCHOOLS) as SpellSchool[];
const schoolIn = (text: string): SpellSchool | undefined =>
  ENGLISH_SCHOOLS.find(
    (key) => lower(text).includes(lower(key)) || lower(text).includes(lower(SCHOOLS[key])),
  );

const classesIn = (text: string): CharacterClass[] =>
  (Object.keys(CLASSES) as CharacterClass[]).filter(
    (key) => lower(text).includes(lower(key)) || lower(text).includes(lower(CLASSES[key])),
  );

export function spellIn(pasted: string): { name?: string; sheet: SpellView } {
  const blocks = blocksOf(pasted);
  const name = nameOf(blocks);
  const sheet: SpellView = {
    ...{ level: 1, school: 'EVOCATION', classes: [], castingTime: 'Acción', range: '' },
    ...{ components: '', duration: 'Instantáneo', concentration: false, ritual: false, text: '' },
  };
  const at = blocks.findIndex(({ text }, i) => i < 3 && text.length < 160 && !!schoolIn(text));
  if (at >= 0) {
    // It can be alone in its line, or with the facts after it.
    const [kind] = /^[^\n]*?(?:\([^)]*\)|(?=\s(?:tiempo de lanzamiento|casting time)\b)|$)/i.exec(
      blocks[at].text,
    )!;
    sheet.school = schoolIn(kind) ?? 'EVOCATION';
    sheet.level = /truco|cantrip/i.test(kind) ? 0 : (levelTold(kind) ?? 1);
    sheet.classes = classesIn(/\(([^)]*)\)/.exec(kind)?.[1] ?? '');
    sheet.ritual = /ritual/i.test(blocks[at].text);
    const rest = blocks[at].text.slice(kind.length).trim();
    blocks.splice(at, 1, ...(rest ? [{ head: false, text: rest }] : []));
  }
  const rest = factsOf(blocks, [
    [
      /^(tiempo de lanzamiento|casting time)$/i,
      (value) => {
        sheet.castingTime = value;
        sheet.ritual ||= /ritual/i.test(value);
      },
    ],
    [/^(alcance|range)$/i, (value) => (sheet.range = value)],
    [/^(componentes?|components?)$/i, (value) => (sheet.components = value)],
    [
      /^(duración|duration)$/i,
      (value) => {
        sheet.duration = value;
        sheet.concentration = /concentra/i.test(value);
      },
    ],
    [/^(clases|classes)$/i, (value) => (sheet.classes = classesIn(value))],
  ]);
  return { name, sheet: { ...sheet, text: textOf(rest) } };
}

const ITEM_KINDS: readonly [RegExp, MagicItemCategory][] = [
  [/^(armadura|armor|escudo|shield)/i, 'ARMOR'],
  [/^(arma|weapon)/i, 'WEAPON'],
  [/^(anillo|ring)/i, 'RING'],
  [/^(bastón|staff)/i, 'STAFF'],
  [/^(objeto maravilloso|wondrous)/i, 'WONDROUS'],
  [/^(pergamino|scroll)/i, 'SCROLL'],
  [/^(poción|potion)/i, 'POTION'],
  [/^(vara|rod)\b/i, 'ROD'],
  [/^(varita|wand)/i, 'WAND'],
];
/** From the longest one, because "rare" is inside of "very rare". */
const ITEM_RARITIES: readonly [RegExp, Rarity][] = [
  [/muy rar[ao]|very rare/i, 'VERY_RARE'],
  [/infrecuente|poco común|uncommon/i, 'UNCOMMON'],
  [/legendari[ao]|legendary/i, 'LEGENDARY'],
  [/artefacto|artifact/i, 'ARTIFACT'],
  [/varía|variable|varies/i, 'VARIES'],
  [/\brar[ao]\b|\brare\b/i, 'RARE'],
  [/común|common/i, 'COMMON'],
];

export function magicItemIn(pasted: string): { name?: string; sheet: MagicItemView } {
  const blocks = blocksOf(pasted);
  const name = nameOf(blocks);
  const sheet: MagicItemView = { category: 'WONDROUS', rarity: 'UNCOMMON', text: '' };
  const at = blocks.findIndex(
    ({ text }, i) => i < 3 && text.length < 200 && ITEM_KINDS.some(([kind]) => kind.test(text)),
  );
  if (at >= 0) {
    const [{ text }] = blocks.splice(at, 1);
    sheet.category = ITEM_KINDS.find(([kind]) => kind.test(text))![1];
    sheet.rarity = ITEM_RARITIES.find(([rarity]) => rarity.test(text))?.[1] ?? 'UNCOMMON';
    sheet.only = /^[^(,]+\(([^)]+)\)/.exec(text)?.[1];
    sheet.attunement = /\(([^)]*(?:sintoniz|attunement)[^)]*)\)/i.exec(text)?.[1];
  }
  return { name, sheet: { ...sheet, text: textOf(blocks) } };
}

/** The names of the lists, for whoever wants to correct what has been understood. */
export const ITEM_NAMES = ITEMS;
export const RARITY_NAMES = RARITIES;
