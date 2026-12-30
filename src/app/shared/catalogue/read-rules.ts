import { Block, read, readLine, Span } from '../writing/marks';

/** A table. Some of its rows are only the name of the ones that come after. */
export interface Grid {
  kind: 'table';
  head: Span[][];
  rows: { cells: Span[][]; isAName: boolean }[];
}

const cellsOf = (line: string): Span[][] =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => readLine(cell.trim()));

function table([head, , ...rows]: string[]): Grid {
  return {
    kind: 'table',
    head: cellsOf(head),
    rows: rows.map((row) => {
      const cells = cellsOf(row);
      return { cells, isAName: cells.slice(1).every((cell) => !cell.length) };
    }),
  };
}

/** Reads a text of the catalogue, which has the same marks as the ones of the story, and also tables. */
export function readRules(text: string): (Block | Grid)[] {
  const blocks: (Block | Grid)[] = [];
  let lines: string[] = [];
  let inATable = false;
  const end = () => {
    if (lines.length) {
      blocks.push(...(inATable ? [table(lines)] : read(lines.join('\n'))));
    }
    lines = [];
  };
  for (const line of text.split('\n')) {
    if (line.startsWith('|') !== inATable) {
      end();
      inATable = !inATable;
    }
    lines.push(line);
  }
  end();
  return blocks;
}
