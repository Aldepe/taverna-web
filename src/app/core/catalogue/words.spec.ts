import { entryOf } from '../../../testing/pretend-catalogue';
import { CHALLENGES, withScore, worthOf } from './monsters';
import {
  challengeOf,
  descriptionOf,
  kindOf,
  legendaryOf,
  signed,
  subtitleOf,
  thousands,
  usesOf,
  valueOf,
} from './words';

describe('the names of the Spanish books', () => {
  it('agree with what they talk about', () => {
    expect(kindOf({ type: 'BEAST', sizes: ['TINY'] })).toBe('Bestia Diminuta');
    expect(kindOf({ type: 'HUMANOID', sizes: ['MEDIUM', 'SMALL'] })).toBe(
      'Humanoide Mediano o Pequeño',
    );
    expect(kindOf({ type: 'BEAST', sizes: ['LARGE'], swarmOf: 'TINY' })).toBe(
      'Enjambre Grande de bestias Diminutas',
    );
  });

  it('say what a monster is', () => {
    expect(descriptionOf(entryOf('Merrow').monster!)).toBe('Monstruosidad Grande, caótica malvada');
    expect(challengeOf(entryOf('Aboleth').monster!)).toBe(
      '10 (5.900 PX, o 7.200 en su guarida; bonificador por competencia +4)',
    );
    expect(legendaryOf(entryOf('Aboleth').monster!)).toContain('Tiene 3 (4 en su guarida)');
    expect(legendaryOf(entryOf('Merrow').monster!)).toBe('');
  });

  it('say what everything else is', () => {
    const said = (name: string) => subtitleOf(entryOf(name));

    expect(said('Bola de fuego')).toBe('Evocación de nivel 3 (hechicero, mago)');
    expect(said('Luz')).toMatch(/^Truco de evocación \(/);
    expect(said('Arco largo')).toBe('Arma a distancia marcial');
    expect(said('Bolsa de contención')).toBe('Objeto maravilloso, infrecuente');
    expect(said('Agarrado')).toBe('Estado');
  });

  it('say how often something can be done', () => {
    expect(usesOf({ per: 'DAY', times: 3, timesInLair: 4 })).toBe('3/día, o 4/día en su guarida');
    expect(usesOf({ per: 'RECHARGE', times: 1, from: 5 })).toBe('Recarga 5–6');
    expect(usesOf({ per: 'RECHARGE', times: 1, from: 6 })).toBe('Recarga 6');
    expect(usesOf({ per: 'REST', times: 1 })).toBe('Recarga tras un descanso');
  });

  it('write the numbers as people do', () => {
    expect([thousands(450), thousands(5900), thousands(155_000)]).toEqual([
      '450',
      '5.900',
      '155.000',
    ]);
    expect([signed(3), signed(0), signed(-1)]).toEqual(['+3', '+0', '−1']);
    expect([valueOf('1/8'), valueOf('17')]).toEqual([0.125, 17]);
  });
});

describe('a monster of the DM', () => {
  it('gets what goes with its challenge', () => {
    expect(worthOf('0')).toEqual({ challenge: '0', experience: 10, proficiency: 2 });
    expect(worthOf('1/2')).toEqual({ challenge: '1/2', experience: 100, proficiency: 2 });
    expect(worthOf('5')).toEqual({ challenge: '5', experience: 1800, proficiency: 3 });
    expect(worthOf('30')).toEqual({ challenge: '30', experience: 155_000, proficiency: 9 });
    expect(CHALLENGES).toHaveLength(34);
  });

  it('is worth the same as the ones of the book', () => {
    for (const name of ['Aboleth', 'Merrow', 'Guerrero sahuagin', 'Mago', 'Dragón rojo adulto']) {
      const { challenge, experience, proficiency } = entryOf(name).monster!;
      expect(worthOf(challenge)).toEqual({ challenge, experience, proficiency });
    }
  });

  it('goes on being as good at saving itself when an ability changes', () => {
    const { abilities } = entryOf('Aboleth').monster!;

    // From 9 with +3 to 15: three more in the ability, and three more to save itself.
    expect(withScore(abilities, 'dexterity', 15).dexterity).toEqual({ score: 15, save: 6 });
    expect(abilities.dexterity).toEqual({ score: 9, save: 3 });
  });
});
