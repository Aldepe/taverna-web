import { ENTRIES } from '../../../testing/pretend-catalogue';
import { deedOf, isADeed, partsOf } from './deeds';

describe('what somebody does in a fight', () => {
  it('has the bonus, the damage and how far it reaches', () => {
    const claw =
      '*Tirada de ataque cuerpo a cuerpo:* +14, alcance 3 m. *Acierto:* 13 (1d10 + 8) de daño cortante más 5 (2d4) de daño de fuego.';

    expect(deedOf(claw)).toEqual({
      ...{ hit: '+14', save: undefined, reach: '3 m' },
      damage: [
        { average: '13', dice: '1d10 + 8', type: 'cortante' },
        { average: '5', dice: '2d4', type: 'fuego' },
      ],
    });
  });

  it('can be thrown, or do always the same', () => {
    const harpoon =
      '*Tirada de ataque cuerpo a cuerpo o a distancia:* +6, alcance 1,5 m o 6/18 m a distancia. *Acierto:* 1 de daño perforante.';

    expect(deedOf(harpoon).reach).toBe('1,5 m o 6/18 m a distancia');
    expect(deedOf(harpoon).damage).toEqual([{ average: '1', dice: undefined, type: 'perforante' }]);
  });

  it('can be something that the others have to resist', () => {
    const breath =
      '*Tirada de salvación de Destreza:* CD 21, todas las criaturas en un cono de 18 m. *Fallo:* 59 (17d6) de daño de fuego. *Éxito:* la mitad del daño.';

    const { save, hit, damage } = deedOf(breath);
    expect(save).toEqual({ dc: 21, ability: 'Destreza', half: true });
    expect(hit).toBeUndefined();
    expect(damage[0]).toEqual({ average: '59', dice: '17d6', type: 'fuego' });
  });

  it('is also understood in English', () => {
    const bite = '*Melee Attack Roll:* +4, reach 5 ft. *Hit:* 5 (1d6 + 2) Piercing damage.';

    expect(deedOf(bite)).toMatchObject({ hit: '+4', reach: '5 ft' });
    expect(deedOf(bite).damage).toEqual([{ average: '5', dice: '1d6 + 2', type: 'perforante' }]);
    expect(deedOf('*Dexterity Saving Throw:* DC 15, each creature nearby.').save).toEqual({
      ...{ dc: 15, ability: 'Dexterity', half: false },
    });
  });

  it('is understood as the older books say it', () => {
    const claw =
      'Melee Weapon Attack: +8 to hit, reach 5 ft., one target. Hit: 11 (2d6 + 4) slashing damage plus 7 (2d6) fire damage.';
    const breath =
      'Each creature in a 60-foot line must make a DC 18 Dexterity saving throw, taking 54 (12d8) acid damage on a failed save, or half as much damage on a successful one.';

    expect(deedOf(claw)).toEqual({
      ...{ hit: '+8', save: undefined, reach: '5 ft' },
      damage: [
        { average: '11', dice: '2d6 + 4', type: 'cortante' },
        { average: '7', dice: '2d6', type: 'fuego' },
      ],
    });
    expect(deedOf(breath)).toMatchObject({
      ...{ hit: undefined, save: { dc: 18, ability: 'Dexterity', half: true } },
      damage: [{ average: '54', dice: '12d8', type: 'ácido' }],
    });
  });

  it('may not have any of that', () => {
    expect(isADeed(deedOf('El merrow realiza dos ataques en cualquier combinación.'))).toBe(false);
  });

  it('is read in all the attacks that say that they are one', () => {
    const features = ENTRIES.flatMap(({ monster }) => [
      ...(monster?.actions ?? []),
      ...(monster?.legendaryActions ?? []),
    ]);
    const attacks = features.filter(({ text }) => text.startsWith('*Tirada de ataque'));

    expect(attacks).toHaveLength(8);
    for (const { text } of attacks) {
      expect(deedOf(text)).toMatchObject({
        ...{ hit: expect.stringMatching(/^\+\d+$/) as string, reach: expect.any(String) as string },
      });
    }
  });
});

describe('the numbers of a text', () => {
  it('stand out from the words', () => {
    const parts = partsOf('+6, alcance 1,5 m. Con 11 (2d6 + 4) de daño, o CD 13. Sube 1d6.');

    expect(parts.filter(({ is }) => is)).toEqual([
      { text: '+6', is: 'hit' },
      { text: '11', is: 'hurt' },
      { text: 'CD 13', is: 'dc' },
    ]);
  });

  it('are the dice of a spell', () => {
    expect(partsOf('Sufrirá 8d6 de daño de fuego.')[1]).toEqual({ text: '8d6', is: 'hurt' });
  });

  it('never lose a letter', () => {
    for (const { monster, spell } of ENTRIES) {
      for (const text of [spell?.text ?? '', ...(monster?.actions ?? []).map((it) => it.text)]) {
        expect(
          partsOf(text)
            .map((part) => part.text)
            .join(''),
        ).toBe(text);
      }
    }
  });
});
