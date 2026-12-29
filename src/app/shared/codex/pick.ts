/** Always the same number for the same text, so that each one keeps their colours for ever. */
export function pick(text: string, options: number): number {
  let hash = 0;
  for (const character of text) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return hash % options;
}

/** The first letter that can be drawn big, or a star when there is none. */
export function initialOf(name: string): string {
  return (/[\p{L}\p{N}]/u.exec(name.normalize('NFC'))?.[0] ?? '✶').toLocaleUpperCase('es');
}

/** Several goblins are of the same one, so the number at the end does not count. */
export const familyOf = (name: string): string => name.replace(/\s+\d+$/, '') || name;
