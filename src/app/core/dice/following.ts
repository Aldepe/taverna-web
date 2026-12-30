import { inject, Injectable } from '@angular/core';
import { RollView } from '../api/models';
import { Heroes } from '../heroes/heroes';
import { plus } from '../heroes/words';
import { Rolling } from './rolling';

/** After hitting somebody comes the damage, with the same weapon or with the same spell. */
@Injectable()
export class Following {
  private readonly heroes = inject(Heroes);
  private readonly rolling = inject(Rolling);

  /** Nothing happens when whoever has rolled does not have a sheet: their damage is in the bestiary. */
  async hurt({ creature = '', label = '', natural = 0, aim }: RollView): Promise<void> {
    const numbers = this.heroes.whole(creature)?.whole.numbers;
    const attack = numbers?.attacks.find(({ name = '' }) => name === label);
    const spell = numbers?.spells.find(({ name }) => name === label);
    this.rolling.target.set(aim?.token);
    if (attack && numbers) {
      const critical = natural >= numbers.criticalFrom;
      const { key, dice, damage, type } = attack;
      const parts = [{ dice: `${dice}${plus(damage.total)}`, type }];
      await this.rolling.roll(creature, { kind: 'DAMAGE', key, critical }, label, parts);
    } else if (spell) {
      const parts = spell.dice.map(({ formula, type }) => ({ dice: formula, type }));
      await this.rolling.hurtWith(creature, spell, parts, natural === 20);
    }
  }
}
