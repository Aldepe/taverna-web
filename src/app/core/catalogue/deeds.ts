/**
 * What somebody looks for in the middle of a fight, which in the document is inside a text. It understands Spanish and
 * also English, because some of the monsters can come like that.
 */
export interface Deed {
  /** What is added to the die to attack. */
  hit?: string;
  /** What the others need to save themselves, and with what. */
  save?: { dc: number; ability: string };
  damage: { average: string; dice?: string; type: string }[];
  reach?: string;
}

export interface Part {
  text: string;
  is?: 'hit' | 'dc' | 'hurt';
}

const DICE = String.raw`\d+d\d+(?:\s?[+−-]\s?\d+)?`;
const HIT = /(?:Tirada de ataque|Attack Roll)[^*:]*:\**\s*([+−]\d+)/;
const SAVE =
  /(?:[Tt]irada de salvación de (\p{L}+)|(\p{L}+) Saving Throw)\**:\**\s*(?:CD|DC) (\d+)/u;
const REACH = /(?:alcance|reach|range) ([^*]+?)(?=\.\s|\.$|, |\. ?\*)/;
const HURT = new RegExp(
  String.raw`(\d+)(?: \((${DICE})\))? (?:de daño(?: de)? (?!del )(\p{L}+)|(\p{L}+) damage)`,
  'gu',
);
/** The numbers that stand out from the rest of the text. */
const NUMBERS = new RegExp(
  String.raw`(?<hit>[+−]\d+(?=, (?:alcance|reach|range)))|(?<dc>(?:CD|DC) \d+)|(?<hurt>\d+(?= \(${DICE}\))|${DICE}(?= de daño))`,
  'gu',
);

export function deedOf(text: string): Deed {
  // Only what it does, and not what happens later to whoever has been caught.
  const [first] = text.split('\n');
  const save = SAVE.exec(first);
  const hit = HIT.exec(first)?.[1];
  return {
    hit,
    save: save && !hit ? { dc: Number(save[3]), ability: save[1] ?? save[2] } : undefined,
    damage: [...first.matchAll(HURT)].slice(0, hit || save ? 2 : 0).map((found) => ({
      average: found[1],
      dice: found[2],
      type: (found[3] ?? found[4]).toLowerCase(),
    })),
    reach: hit ? REACH.exec(first)?.[1] : undefined,
  };
}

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
