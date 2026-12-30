import { entryOf } from '../../../testing/pretend-catalogue';
import { readRules } from './read-rules';

const words = (spans: { text: string }[]) => spans.map(({ text }) => text).join('');

describe('a text of the rules', () => {
  it('has paragraphs, lists and headings, as the ones of the story', () => {
    const kinds = readRules('Hola.\n\n## Uno\n\n- a\n- b').map(({ kind }) => kind);

    expect(kinds).toEqual(['paragraph', 'heading', 'bullets']);
  });

  it('can have a table in the middle', () => {
    const [before, table, after] = readRules(
      'Antes.\n\n| Nivel | **Baja** |\n| --- | --- |\n| 1 | 50 |\n| 2 |  |\n\nDespués.',
    );

    expect([before.kind, table.kind, after.kind]).toEqual(['paragraph', 'table', 'paragraph']);
    if (table.kind === 'table') {
      expect(table.head.map(words)).toEqual(['Nivel', 'Baja']);
      expect(table.head[1][0].bold).toBe(true);
      expect(table.rows.map(({ cells }) => cells.map(words))).toEqual([
        ['1', '50'],
        ['2', ''],
      ]);
    }
  });

  it('can give a name to some of the rows', () => {
    const [table] = readRules('| A | B |\n| --- | --- |\n| *Armas* |  |\n| Daga | 2 po |');

    expect(table.kind === 'table' && table.rows.map(({ isAName }) => isAName)).toEqual([
      true,
      false,
    ]);
  });

  it('is one of the real ones', () => {
    const table = readRules(entryOf('Ritmo de viaje').rule!.text).find(
      ({ kind }) => kind === 'table',
    );

    expect(table?.kind === 'table' && table.rows.length).toBeGreaterThan(2);
  });
});
