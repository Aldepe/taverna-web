import { inject, Injectable } from '@angular/core';
import {
  BlowKind,
  Condition,
  CreatureView,
  HealthShown,
  Light,
  SheetView,
  TableCommand,
} from '../../../core/api/models';
import { newId } from '../../../core/new-id';
import { Table } from '../table';

/** What the DM can change of how somebody looks. */
export type Look = Partial<Pick<CreatureView, 'name' | 'image' | 'emblem' | 'size' | 'owner'>>;

/** What whoever plays with somebody can change too. Without a maximum, nobody counts their points. */
export interface Numbers {
  maxHealth?: number;
  armorClass?: number;
  initiativeBonus: number;
  speed: string;
  /** How many metres it sees without any light. */
  darkvision: number;
}

export interface Target {
  token: string;
  half: boolean;
}

/** What is known about each creature, and what happens to it. */
@Injectable()
export class Creatures {
  private readonly table = inject(Table);

  /** Whether it could be done. */
  look(token: string, changes: Look): Promise<boolean> {
    const before = this.of(token);
    if (!before) {
      return Promise.resolve(false);
    }
    const { name, image, emblem, size, owner } = { ...before, ...changes };
    return this.change(
      token,
      (creature) => ({ ...creature, ...changes }),
      (version) => ({
        ...{ type: 'EDIT_CREATURE', token, version },
        ...{ name, image, emblem, size, owner },
      }),
    );
  }

  numbers(token: string, changes: Partial<Numbers>): Promise<boolean> {
    const { maxHealth, ...stats } = { ...numbersOf(this.of(token)), ...changes };
    return this.change(
      token,
      (creature) => ({
        ...creature,
        health: withMaximum(creature.health, maxHealth),
        sheet: { ...creature.sheet!, ...stats },
      }),
      (version) => ({ type: 'WRITE_NUMBERS', token, maxHealth, ...stats, version }),
    );
  }

  notes(token: string, notes: string): Promise<boolean> {
    return this.change(
      token,
      (creature) => withSecrets(creature, { notes }),
      () => ({ type: 'WRITE_NOTES', token, notes }),
    );
  }

  /** How much of its health the players see. Without anything, it is as the table says. */
  showHealth(token: string, shown?: HealthShown): Promise<boolean> {
    return this.change(
      token,
      (creature) => withSecrets(creature, { shown }),
      () => ({ type: 'SHOW_HEALTH', token, shown }),
    );
  }

  /** What it carries to see in the dark. Without anything, it puts it out. */
  carry(token: string, light?: Light): Promise<boolean> {
    const before = this.of(token)?.light;
    const take = (what?: Light) => () =>
      this.change(
        token,
        (creature) => ({ ...creature, light: what }),
        () => ({ type: 'CARRY_LIGHT', token, light: what }),
      );
    return this.table.deed(take(light), take(before));
  }

  hide(token: string, hidden: boolean): Promise<boolean> {
    return this.table.change(
      token,
      (now) => ({ ...now, hidden }),
      ({ token: version }) => ({ type: 'HIDE_TOKEN', token, hidden, version }),
    );
  }

  /** All the times that it has done something that it can only do a few times. Nobody else gets to know. */
  use(token: string, power: number, used: number): Promise<boolean> {
    const before = this.of(token)?.sheet?.secrets?.nature?.powers[power]?.used ?? 0;
    const say = (times: number) => () =>
      this.table.fight({ type: 'USE_POWER', token, power, used: times }, token);
    return this.table.deed(say(used), say(before));
  }

  strike(kind: BlowKind, amount: number, targets: readonly Target[]): Promise<boolean> {
    const only = targets.length === 1 ? targets[0].token : undefined;
    let blows: string[] = [];
    return this.table.deed(
      () => {
        const sent = targets.map((target) => ({ ...target, blow: newId() }));
        blows = sent.map(({ blow }) => blow);
        return this.table.fight({ type: 'STRIKE', kind, amount, targets: sent }, only);
      },
      () => this.table.fight({ type: 'UNDO_BLOWS', blows }, only),
    );
  }

  /** With some rounds, it ends by itself after so many turns of whoever suffers it. */
  putState(token: string, condition: Condition, level = 1, rounds?: number): Promise<boolean> {
    const before = this.of(token)?.states.find((state) => state.condition === condition);
    const put = (what: number, long?: number) => () =>
      this.table.fight({ type: 'PUT_STATE', token, condition, level: what, rounds: long }, token);
    return this.table.deed(
      put(level, rounds),
      before ? put(before.level) : () => this.withoutState(token, condition),
    );
  }

  takeStateAway(token: string, condition: Condition): Promise<boolean> {
    const before = this.of(token)?.states.find((state) => state.condition === condition);
    return this.table.deed(
      () => this.withoutState(token, condition),
      () =>
        this.table.fight({ type: 'PUT_STATE', token, condition, level: before?.level ?? 1 }, token),
    );
  }

  private withoutState(token: string, condition: Condition): Promise<boolean> {
    return this.table.fight({ type: 'TAKE_STATE_AWAY', token, condition }, token);
  }

  private of(token: string): CreatureView | undefined {
    return this.table.tokens().get(token)?.creature;
  }

  private change(
    token: string,
    how: (creature: CreatureView) => CreatureView,
    command: (version: number) => TableCommand,
  ): Promise<boolean> {
    return this.table.change(
      token,
      (now) => ({ ...now, creature: how(now.creature) }),
      ({ sheet }) => command(sheet),
    );
  }
}

export function numbersOf(creature?: CreatureView): Numbers {
  const { health, sheet } = creature ?? {};
  return {
    maxHealth: health?.type === 'NUMBERS' ? health.max : undefined,
    armorClass: sheet?.armorClass,
    initiativeBonus: sheet?.initiativeBonus ?? 0,
    speed: sheet?.speed ?? '',
    darkvision: sheet?.darkvision ?? 0,
  };
}

/** The same as the server does: whoever was unhurt still is. */
function withMaximum(health: CreatureView['health'], max?: number): CreatureView['health'] {
  if (max === undefined) {
    return undefined;
  }
  if (health?.type !== 'NUMBERS') {
    return { type: 'NUMBERS', max, current: max, temporary: 0 };
  }
  const { current } = health;
  return { ...health, max, current: current === health.max ? max : Math.min(current, max) };
}

const withSecrets = (
  { sheet, ...creature }: CreatureView,
  changes: Partial<NonNullable<SheetView['secrets']>>,
): CreatureView => ({
  ...creature,
  sheet: sheet && { ...sheet, secrets: { notes: '', ...sheet.secrets, ...changes } },
});
