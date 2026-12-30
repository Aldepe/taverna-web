import { inject, Injectable } from '@angular/core';
import { RollView, TokenView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { Deed, deedOf } from '../../../core/catalogue/deeds';
import { SECTIONS, signed } from '../../../core/catalogue/words';
import { Following } from '../../../core/dice/following';
import { pieceOf, Rolling } from '../../../core/dice/rolling';
import { Heroes } from '../../../core/heroes/heroes';
import { abilityCalled, AbilityKey, whatFor } from '../../../core/heroes/words';
import { Table } from '../table';

/** The dice of whoever has no sheet of their own: their numbers are in the texts of the bestiary. */
@Injectable()
export class MonsterDice {
  private readonly table = inject(Table);
  private readonly rolling = inject(Rolling);
  private readonly following = inject(Following);
  private readonly heroes = inject(Heroes);
  private readonly catalogue = inject(Catalogue);

  private get map(): string {
    return this.table.map()!.id;
  }

  attack({ id }: TokenView, label: string, { hit = '+0' }: Deed): Promise<void> {
    const bonus = Number(hit.replace('−', '-'));
    return this.rolling.rollFor(this.map, id, { kind: 'ATTACK', label, bonus }, label);
  }

  /** What it does by itself, without throwing anything, is also damage. */
  hurt({ id }: TokenView, label: string, { damage, save }: Deed, critical = false): Promise<void> {
    const pieces = damage.map(({ dice, average, type }) => pieceOf(dice ?? average, type));
    const ability = save && abilityCalled(save.ability);
    const against = ability && { difficulty: save.dc, save: ability, half: save.half };
    const roll = { kind: 'DAMAGE', label, pieces, critical, against } as const;
    return this.rolling.rollFor(this.map, id, roll, label);
  }

  check({ id }: TokenView, kind: 'ABILITY' | 'SAVE', key: AbilityKey, bonus: number) {
    const what = `${whatFor(kind, key)} ${signed(bonus)}`;
    return this.rolling.rollFor(this.map, id, { kind, key, bonus }, what);
  }

  /** After hitting somebody comes the damage. If it is not of a character, it is of one of these. */
  follow(roll: RollView): Promise<void> {
    if (this.heroes.whole(roll.creature ?? '')) {
      return this.following.hurt(roll);
    }
    const token = [...this.table.tokens().values()].find(
      ({ creature }) => creature.id === roll.creature,
    );
    const monster = this.catalogue.entry(
      token?.creature.sheet?.secrets?.nature?.monster ?? '',
    )?.monster;
    const feature = SECTIONS.flatMap(([section]) => monster?.[section] ?? []).find(
      ({ name }) => name === roll.label,
    );
    if (!token || !feature) {
      return Promise.resolve();
    }
    this.rolling.target.set(roll.aim?.token);
    return this.hurt(token, feature.name, deedOf(feature.text), roll.natural === 20);
  }
}
