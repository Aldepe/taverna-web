/**
 * What somebody looks for in the middle of a fight, which in the document is inside a text. It understands Spanish and
 * also English, with the words of 2024 and with the ones of 2014, because some of the monsters can come like that.
 */
export interface Deed {
  /** What is added to the die to attack. */
  hit?: string;
  /** What the others need to save themselves, with what, and whether they still get half of it. */
  save?: { dc: number; ability: string; half: boolean };
  damage: { average: string; dice?: string; type: string }[];
  reach?: string;
}

export interface Part {
  text: string;
  is?: 'hit' | 'dc' | 'hurt';
}

const DICE = String.raw`\d+d\d+(?:\s?[+−-]\s?\d+)?`;
const HIT = /(?:Tirada de ataque|Attack Roll)[^*:]*:\**\s*([+−]\d+)|([+−]\d+) to hit/;
const SAVE =
  /(?:[Tt]irada de salvación de (\p{L}+)|(\p{L}+) Saving Throw)\**:\**\s*(?:CD|DC) (\d+)/u;
const OLD_SAVE = /DC (\d+) (\p{L}+) sav/u;
const HALF = /la mitad|half (?:as much|damage|the)/i;
const REACH = /(?:alcance|reach|range) ([^*]+?)(?=\.,|\.\s|\.$|, |\. ?\*)/;
const HURT = new RegExp(
  String.raw`(\d+)(?: \((${DICE})\))? (?:de daño(?: de)? (?!del )(\p{L}+)|(\p{L}+) damage)`,
  'gu',
);
/** The numbers that stand out from the rest of the text. */
const NUMBERS = new RegExp(
  String.raw`(?<hit>[+−]\d+(?=, (?:alcance|reach|range)| to hit))|(?<dc>(?:CD|DC) \d+)|(?<hurt>\d+(?= \(${DICE}\))|${DICE}(?= de daño))`,
  'gu',
);

export function deedOf(text: string): Deed {
  // Only what it does, and not what happens later to whoever has been caught.
  const [first] = text.split('\n');
  const found = HIT.exec(first);
  const hit = found?.[1] ?? found?.[2];
  const save = hit ? undefined : saveIn(first);
  return {
    hit,
    save: save && { ...save, half: HALF.test(first) },
    damage: [...first.matchAll(HURT)].slice(0, hit || save ? 2 : 0).map((found) => ({
      average: found[1],
      dice: found[2],
      type: typeOf(found[3] ?? found[4]),
    })),
    reach: hit ? REACH.exec(first)?.[1] : undefined,
  };
}

function saveIn(text: string): { dc: number; ability: string } | undefined {
  const [, spanish, english, dc] = SAVE.exec(text) ?? [];
  if (dc) {
    return { dc: Number(dc), ability: spanish ?? english };
  }
  const [, oldDc, ability] = OLD_SAVE.exec(text) ?? [];
  return oldDc ? { dc: Number(oldDc), ability } : undefined;
}

/** In Spanish, whoever has written it. */
const TYPES: Readonly<Record<string, string>> = {
  ...{ slashing: 'cortante', piercing: 'perforante', bludgeoning: 'contundente', fire: 'fuego' },
  ...{ cold: 'frío', lightning: 'relámpago', thunder: 'trueno', acid: 'ácido', poison: 'veneno' },
  ...{ necrotic: 'necrótico', radiant: 'radiante', psychic: 'psíquico', force: 'fuerza' },
};
const typeOf = (word: string): string => TYPES[word.toLowerCase()] ?? word.toLowerCase();

/** Whether there is something in it to show apart. */
export const isADeed = ({ hit, save }: Deed): boolean => !!hit || !!save;

/** A text in pieces, so that the numbers can have a colour. */
export function partsOf(text: string): Part[] {
  const parts: Part[] = [];
  let end = 0;
  for (const found of text.matchAll(NUMBERS)) {
    if (found.index > end) {
      parts.push({ text: text.slice(end, found.index) });
    }
    const { hit, dc } = found.groups!;
    parts.push({ text: found[0], is: hit ? 'hit' : dc ? 'dc' : 'hurt' });
    end = found.index + found[0].length;
  }
  if (end < text.length) {
    parts.push({ text: text.slice(end) });
  }
  return parts;
}
