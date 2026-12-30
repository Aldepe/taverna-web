/** A part of a text that is written in the same way. With a page, it is a mention that leads there. */
export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  page?: string;
}

/** What a text is made of. A paragraph can have several lines, and a list has its items. */
export interface Block {
  kind: 'paragraph' | 'heading' | 'bullets' | 'numbers';
  lines: Span[][];
}

/**
 * Something after a bar, a mention, or stars. In that order, so that what is after a bar is never anything else. The
 * server reads them in the same way, and the tests of both have the same examples.
 */
const MARKS =
  /\\([^\n])|\[((?:[^[\]\\\n]|\\[^\n]){1,200})\]\(page:([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\)|(\*+)/g;

const STARTS = [
  { kind: 'heading', mark: /^## / },
  { kind: 'bullets', mark: /^- / },
  { kind: 'numbers', mark: /^\d{1,3}\. / },
] as const;

/** Reads a text with a few marks of Markdown. Nothing in it is ever HTML. */
export function read(text: string): Block[] {
  const blocks: Block[] = [];
  let last: Block | undefined;
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      last = undefined;
      continue;
    }
    const start = STARTS.find(({ mark }) => mark.test(line));
    const kind = start?.kind ?? 'paragraph';
    const spans = readLine(start ? line.replace(start.mark, '') : line);
    if (last?.kind === kind && kind !== 'heading') {
      last.lines.push(spans);
    } else {
      last = { kind, lines: [spans] };
      blocks.push(last);
    }
  }
  return blocks;
}

/** Only what is in a line, whatever it begins with. */
export function readLine(line: string): Span[] {
  const spans: Span[] = [];
  let [bold, italic, end] = [false, false, 0];
  const add = (text: string, page?: string) => {
    const last = spans.at(-1);
    if (last && !page && !last.page && !!last.bold === bold && !!last.italic === italic) {
      last.text += text;
    } else if (text) {
      const how = { ...(bold && { bold }), ...(italic && { italic }), ...(page && { page }) };
      spans.push({ text, ...how });
    }
  };
  for (const found of line.matchAll(MARKS)) {
    const [whole, letter, name, page, stars] = found;
    add(line.slice(end, found.index));
    end = found.index + whole.length;
    if (letter) {
      add(letter);
    } else if (page) {
      add(plain(name), page);
    } else {
      // Two of them are for the bold, and the one that is left for the italics.
      bold = Math.floor(stars.length / 2) % 2 ? !bold : bold;
      italic = stars.length % 2 ? !italic : italic;
    }
  }
  add(line.slice(end));
  return spans;
}

/** Only the words. */
export const plain = (text: string): string =>
  read(text)
    .map(({ lines }) => lines.map((spans) => spans.map((span) => span.text).join('')).join('\n'))
    .join('\n\n');

/** So that what somebody writes with their own hand is not taken for a mark. */
export const escaped = (text: string): string => text.replace(/[\\*[\]]/g, '\\$&');

/** The same for how a line begins. */
export const escapedStart = (line: string): string =>
  STARTS.some(({ mark }) => mark.test(line)) ? `\\${line}` : line;
