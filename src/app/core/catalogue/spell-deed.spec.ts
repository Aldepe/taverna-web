import { deedOfSpell } from './spell-deed';

describe('what is rolled for a spell that somebody has written', () => {
  it('can be resisted, and hurts more with a better slot', () => {
    expect(
      deedOfSpell(
        'Cada criatura hace una tirada de salvación de Destreza. Si falla, sufre 8d6 de daño de fuego, y si no, la mitad.\n\n**Con un espacio de conjuro de nivel superior.** El daño aumenta en 1d6 por cada nivel del espacio por encima de 3.',
        3,
      ),
    ).toEqual({
      ...{ save: 'DEXTERITY', half: true },
      rolls: [{ dice: '8d6', type: 'fuego', as: 'DAMAGE', higher: '1d6', every: 1 }],
    });
  });

  it('can be an attack, and a cantrip gets stronger by itself', () => {
    expect(
      deedOfSpell(
        'Make a ranged spell attack. On a hit, it takes 1d10 cold damage.\n\nCantrip Upgrade. The damage increases by 1d10 when you reach levels 5, 11 and 17.',
        0,
      ),
    ).toEqual({
      ...{ attack: 'RANGED', cantrip: true },
      rolls: [{ dice: '1d10', type: 'frío', as: 'DAMAGE' }],
    });
  });

  it('can cure', () => {
    expect(
      deedOfSpell(
        'Una criatura recupera una cantidad de puntos de golpe igual a 2d8 más tu modificador por aptitud mágica.',
        1,
      ),
    ).toEqual({ rolls: [{ dice: '2d8', ability: true, as: 'HEAL' }] });
    expect(deedOfSpell('The target regains 3d4 hit points.', 2)).toEqual({
      rolls: [{ dice: '3d4', as: 'HEAL' }],
    });
  });

  it('may not need any die', () => {
    expect(deedOfSpell('Aparece una luz.', 0)).toBeUndefined();
  });
});
