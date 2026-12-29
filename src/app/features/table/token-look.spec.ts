import { TokenView } from '../../core/api/models';
import { nextName } from './token-look';

describe('the name of a new token', () => {
  const named = (...names: string[]) => names.map((name) => ({ creature: { name } }) as TokenView);

  it('goes on counting the ones of its kind', () => {
    expect(nextName('Trasgo', [])).toBe('Trasgo');
    expect(nextName('Trasgo', named('Trasgo', 'Dragón'))).toBe('Trasgo 2');
    expect(nextName('Trasgo 2', named('Trasgo', 'Trasgo 2', 'Trasgo 7'))).toBe('Trasgo 8');
  });

  it('fits in a token, although the one that it comes from only just did', () => {
    const long = 'a'.repeat(40);

    expect(nextName(long, named(long))).toHaveLength(40);
    expect(nextName(long, named(long))).toMatch(/a 2$/);
  });
});
