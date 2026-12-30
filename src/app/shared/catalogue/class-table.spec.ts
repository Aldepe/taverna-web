import { HeroClassView } from '../../core/api/models';
import { tableOf } from './class-table';

/** As much of a paladin as the table needs. */
const paladin = {
  columns: { channel: ['', '', '2', '2'] },
  casting: { prepared: [2, 3, 4, 5], slots: [[2], [2], [3], [3], [4, 2]] },
  features: [
    { key: 'lay-on-hands', name: 'Imponer las manos', level: 1, text: '' },
    { key: 'channel', name: 'Canalizar divinidad', level: 3, text: '' },
    {
      ...{ key: 'improvement', name: 'Mejora de característica', level: 4, text: '' },
      choices: [
        {
          ...{ key: 'choice', of: 'FEAT' },
          amount: {
            steps: [
              { level: 4, value: 1 },
              { level: 8, value: 2 },
            ],
          },
        },
      ],
    },
    {
      ...{ key: 'smites', name: 'Castigos mayores', level: 11, text: '' },
      choices: [
        { key: 'one', of: 'SPELL', level: 11, amount: { fixed: 1 } },
        { key: 'another', of: 'SPELL', level: 13, amount: { fixed: 1 } },
      ],
    },
    {
      ...{ key: 'indomitable', name: 'Indómito', level: 14, text: '' },
      changes: [
        {
          ...{ kind: 'USES', name: 'Indómito', comeback: 'LONG' },
          amount: {
            steps: [
              { level: 14, value: 1 },
              { level: 17, value: 2 },
            ],
          },
        },
      ],
    },
  ],
  subclassLevels: [3, 7],
} as unknown as HeroClassView;

describe('the table of a class', () => {
  const { heads, rows } = tableOf(paladin);
  const features = (level: number) => rows[level - 1][1];

  it('says what comes in each level, also what comes again', () => {
    expect(rows).toHaveLength(20);
    expect(features(1)).toBe('Imponer las manos');
    expect(features(4)).toBe('Mejora de característica');
    expect(features(8)).toBe('Mejora de característica');
    expect(features(9)).toBe('—');
    expect([11, 12, 13].map(features)).toEqual(['Castigos mayores', '—', 'Castigos mayores']);
    expect([14, 16, 17].map(features)).toEqual(['Indómito', '—', 'Indómito']);
  });

  it('says when the subclass is chosen, and when it gives something else', () => {
    expect(features(3)).toBe('Canalizar divinidad, Subclase');
    expect(features(7)).toBe('Rasgo de subclase');
  });

  it('has a column for each level of its spells', () => {
    expect(heads).toEqual(['Nivel', 'Rasgos', 'Canalizar divinidad', 'Preparados', '1', '2']);
    expect(rows[2].slice(2)).toEqual(['2', '4', '3', '—']);
    expect(rows[4].slice(2)).toEqual(['—', '—', '4', '2']);
  });
});
