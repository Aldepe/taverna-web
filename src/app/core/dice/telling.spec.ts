import { DieView, RolledPieceView, RollView } from '../api/models';
import { detailOf, isAHit, isAProposal, outcomeOf, purposeOf, sumOf } from './telling';

const piece = (
  values: number[],
  bonus = 0,
  more: Partial<RolledPieceView> = {},
): RolledPieceView => ({
  dice: values.map((value): DieView => ({ sides: 20, value })),
  ...{ bonus, total: 0 },
  ...more,
});

const roll = (more: Partial<RollView>) =>
  ({ kind: 'SKILL', key: 'PERCEPTION', name: 'Lía', total: 0, ...more }) as RollView;

describe('a roll', () => {
  it('says what it was for', () => {
    expect(purposeOf(roll({}))).toBe('Percepción');
    expect(purposeOf(roll({ kind: 'SAVE', key: 'DEXTERITY' }))).toBe('Salvación de Destreza');
    expect(purposeOf(roll({ kind: 'ATTACK', label: 'Espada larga' }))).toBe('Espada larga');
    expect(purposeOf(roll({ kind: 'DAMAGE', label: 'Espada larga' }))).toBe('Espada larga, daño');
    expect(purposeOf(roll({ kind: 'FREE', key: undefined }))).toBe('Una tirada');
  });

  it('leaves between brackets the die that does not count', () => {
    const both = piece([14, 9], 7);
    both.dice[1].dropped = true;

    expect(sumOf(both)).toBe('14 (9) + 7');
    expect(sumOf(piece([3], -1))).toBe('3 − 1');
    expect(sumOf(piece([], 5))).toBe('5');
  });

  it('names each kind of damage', () => {
    const pieces = [piece([4], 4, { type: 'cortante' }), piece([2, 6], 0, { type: 'radiante' })];

    expect(detailOf(roll({ kind: 'DAMAGE', total: 16, pieces }))).toBe(
      '4 + 4 cortante · 2 + 6 radiante',
    );
  });

  it('does not explain what is already said', () => {
    expect(detailOf(roll({ total: 3, pieces: [piece([3])] }))).toBe('');
    expect(detailOf(roll({ covered: true }))).toBe('Solo tu DM sabe qué ha salido');
    expect(detailOf(roll({ byHand: true, total: 12 }))).toBe('Con dados de verdad');
  });

  it('says how it went against somebody', () => {
    const aim = { token: 't', name: 'Trasgo 1', settled: false };
    const hit = roll({ kind: 'ATTACK', aim: { ...aim, outcome: 'HIT' } });
    const lost = roll({ kind: 'ATTACK', aim: { ...aim, outcome: 'MISS' } });

    expect(outcomeOf(hit)).toBe('Acierta a Trasgo 1');
    expect(outcomeOf(lost)).toBe('Falla contra Trasgo 1');
    expect(outcomeOf(roll({ kind: 'ATTACK', aim }))).toBe('Contra Trasgo 1');
    expect(outcomeOf(roll({ kind: 'DAMAGE', aim }))).toBe('Para Trasgo 1');
    expect([hit, lost].map(isAHit)).toEqual([true, false]);
  });

  it('is a proposal while nobody has decided about it', () => {
    const aim = { token: 't', name: 'Trasgo 1', settled: false };

    expect(isAProposal(roll({ kind: 'DAMAGE', aim }))).toBe(true);
    expect(isAProposal(roll({ kind: 'DAMAGE', aim: { ...aim, settled: true } }))).toBe(false);
    expect(isAProposal(roll({ kind: 'ATTACK', aim }))).toBe(false);
    expect(isAProposal(roll({ kind: 'DAMAGE' }))).toBe(false);
  });
});
