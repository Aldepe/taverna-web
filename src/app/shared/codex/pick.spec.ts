import { initialOf, pick } from './pick';

describe('the drawings', () => {
  it('are always the same for the same person', () => {
    expect(pick('3f1c', 8)).toBe(pick('3f1c', 8));
  });

  it('are shared out among many people', () => {
    const people = Array.from({ length: 200 }, () => crypto.randomUUID());

    expect(new Set(people.map((person) => pick(person, 8))).size).toBe(8);
  });

  it('begin with the first letter, whatever the name is', () => {
    expect(initialOf('álvaro')).toBe('Á');
    expect(initialOf('«La sombra»')).toBe('L');
    expect(initialOf('E\u0301owyn')).toBe('É');
    expect(initialOf('🐉')).toBe('✶');
  });
});
