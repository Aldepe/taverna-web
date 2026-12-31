import { TieView } from '../../core/api/models';
import { around, threadsOf } from './threads';

const known = new Map(['brais', 'elvira', 'faro'].map((id) => [id, id]));
const tie = (id: string, from: string, to: string, more: Partial<TieView> = {}): TieView => ({
  ...{ id, from: { page: from }, to: { page: to } },
  ...{ kind: 'FAMILY', words: 'es el padre de', aside: false },
  ...more,
});

describe('what joins two things', () => {
  it('is what somebody has written, and where one comes out in the other when nobody has', () => {
    const threads = threadsOf(
      [tie('father', 'brais', 'elvira', { back: 'es hija de' })],
      [
        { from: 'elvira', to: 'brais' },
        { from: 'faro', to: 'elvira' },
        { from: 'elvira', to: 'faro' },
      ],
      known,
    );

    expect(threads.map(({ from, words, to }) => `${from} ${words} ${to}`)).toEqual([
      'brais es el padre de elvira',
      'faro habla de elvira',
    ]);
  });

  it('reads from both sides, and the written ones go first', () => {
    const threads = threadsOf(
      [tie('father', 'brais', 'elvira', { back: 'es hija de' })],
      [{ from: 'faro', to: 'elvira' }],
      known,
    );

    expect(around(threads, 'elvira').map(({ words, other }) => `${words} ${other}`)).toEqual([
      ...['es hija de brais', 'sale en faro'],
    ]);
    expect(around(threads, 'brais').map(({ words }) => words)).toEqual(['es el padre de']);
  });

  it('is not there when one of them is not known', () => {
    expect(
      threadsOf([tie('one', 'brais', 'secret')], [{ from: 'secret', to: 'faro' }], known),
    ).toEqual([]);
  });

  it('is a secret for the DM until somebody is told', () => {
    const readers = { everybody: false, players: [] as string[] };
    const [secret, told, open] = threadsOf(
      [
        tie('one', 'brais', 'elvira', { backstage: { readers, version: 0 } }),
        tie('two', 'brais', 'faro', {
          backstage: { readers: { ...readers, players: ['jon'] }, version: 0 },
        }),
        tie('three', 'elvira', 'faro'),
      ],
      [],
      known,
    );

    expect([secret.secret, told.secret, open.secret]).toEqual([true, false, false]);
  });
});
