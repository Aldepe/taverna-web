import {
  BlowKind,
  CombatCommand,
  CombatView,
  CreatureView,
  NumbersView,
  TableMessage,
  TokenView,
  UsePowerCommand,
} from '../app/core/api/models';

/** What the server says after each command. The rest of the message is the same for all of them. */
type News = Pick<Extract<TableMessage, { type: 'TOKEN' }>, 'type' | 'token' | 'blow'> | Ended;
type Ended = Pick<Extract<TableMessage, { type: 'COMBAT' }>, 'type' | 'combat'>;

/**
 * The combat of the server, for the tests of the web: enough of it to play one from the beginning to the end. The rules
 * have their own tests in the backend, so here nobody ties, hides or tries what they cannot do.
 */
export class PretendCombat {
  combat?: CombatView;
  /** What the next dice will say. After them, always 10. */
  readonly dice: number[] = [];
  private readonly blows = new Map<string, { token: string; before: NumbersView }>();

  constructor(private readonly tokens: Map<string, TokenView>) {}

  obey(command: CombatCommand): News[] {
    switch (command.type) {
      case 'JOIN_COMBAT':
        this.combat ??= { round: 0, fighters: [] };
        command.tokens.forEach((token) =>
          this.write(token, this.tokens.get(token)!.creature.owner ? undefined : this.roll(token)),
        );
        return [this.now()];
      case 'LEAVE_COMBAT':
        this.combat!.fighters = this.others(command.token);
        return [this.now()];
      case 'PLAY_BEFORE': {
        const fighter = this.combat!.fighters.find(({ token }) => token === command.token)!;
        const others = this.others(command.token);
        others.splice(
          others.findIndex(({ token }) => token === command.other),
          0,
          fighter,
        );
        this.combat!.fighters = others;
        return [this.now()];
      }
      case 'END_COMBAT':
        this.combat = undefined;
        return [{ type: 'COMBAT' }];
      case 'WRITE_INITIATIVE':
        this.write(command.token, command.value);
        return [this.now()];
      case 'ROLL_INITIATIVE':
        this.write(command.token, this.roll(command.token));
        return [this.now()];
      case 'NEXT_TURN':
        return this.pass(1);
      case 'PREVIOUS_TURN':
        return this.pass(-1);
      case 'STRIKE':
        return command.targets.map(({ token, blow, half }) =>
          this.strike(
            token,
            blow,
            command.kind,
            half ? Math.floor(command.amount / 2) : command.amount,
          ),
        );
      case 'UNDO_BLOWS':
        return command.blows.map((blow) => {
          const { token, before } = this.blows.get(blow)!;
          return this.change(token, { health: before, fallen: !before.current });
        });
      case 'PUT_STATE': {
        const { token, condition, level, rounds } = command;
        const lastRound = rounds && (this.combat?.round ?? 0) + rounds;
        const states = this.without(token, condition);
        return [this.change(token, { states: [...states, { condition, level, lastRound }] })];
      }
      case 'TAKE_STATE_AWAY':
        return [
          this.change(command.token, { states: this.without(command.token, command.condition) }),
        ];
      case 'USE_POWER':
        return [this.use(command)];
    }
  }

  private pass(step: number): News[] {
    const combat = this.combat!;
    const order = combat.fighters.filter(({ initiative }) => initiative !== undefined);
    const now = order.findIndex(({ token }) => token === combat.playing);
    const next = now + step;
    combat.round = Math.max(1, combat.round + Math.floor(next / order.length));
    combat.playing = order[(next + order.length) % order.length].token;
    return [this.now()];
  }

  private strike(id: string, blow: string, kind: BlowKind, amount: number): News {
    const before = this.tokens.get(id)!.creature.health as NumbersView;
    this.blows.set(blow, { token: id, before });
    const { max, current, temporary } = before;
    const fromTemporary = Math.min(temporary, amount);
    const after = {
      HURT: {
        current: Math.max(0, current - amount + fromTemporary),
        temporary: temporary - fromTemporary,
      },
      HEAL: { current: Math.min(max, current + amount) },
      TEMPORARY: { temporary: amount },
    }[kind];
    const health = { ...before, ...after };
    return { ...this.change(id, { health, fallen: !health.current }), blow: { kind, amount } };
  }

  private use({ token: id, power, used }: UsePowerCommand): News {
    const sheet = structuredClone(this.tokens.get(id)!.creature.sheet!);
    sheet.secrets!.nature!.powers[power].used = used;
    return this.change(id, { sheet });
  }

  private change(id: string, some: Partial<CreatureView>): Extract<News, { type: 'TOKEN' }> {
    const token = this.tokens.get(id)!;
    const changed = { ...token, creature: { ...token.creature, ...some } };
    this.tokens.set(id, changed);
    return { type: 'TOKEN', token: changed };
  }

  private write(token: string, initiative?: number): void {
    this.combat!.fighters = [...this.others(token), { token, initiative }].sort(
      (a, b) => (b.initiative ?? -100) - (a.initiative ?? -100),
    );
  }

  private roll(token: string): number {
    const bonus = this.tokens.get(token)!.creature.sheet?.initiativeBonus ?? 0;
    return (this.dice.shift() ?? 10) + bonus;
  }

  private others(token: string): CombatView['fighters'] {
    return this.combat!.fighters.filter((fighter) => fighter.token !== token);
  }

  private without(token: string, condition: string): CreatureView['states'] {
    return this.tokens.get(token)!.creature.states.filter((state) => state.condition !== condition);
  }

  private now(): News {
    return { type: 'COMBAT', combat: structuredClone(this.combat) };
  }
}

const WORDS = [
  { from: 1, wounds: 'UNHURT' },
  { from: 0.501, wounds: 'HURT' },
  { from: 0.201, wounds: 'BLOODIED' },
  { from: 0.001, wounds: 'ALMOST_DOWN' },
  { from: 0, wounds: 'DOWN' },
] as const;

/** The same token for somebody who does not play with it: a word instead of the numbers, and no sheet. */
export function forOthers(token: TokenView): TokenView {
  const { health } = token.creature;
  const part = health?.type === 'NUMBERS' ? health.current / health.max : undefined;
  const word = part === undefined ? undefined : WORDS.find(({ from }) => part >= from)!;
  const creature: CreatureView = {
    ...token.creature,
    health: word && { type: 'WORD', wounds: word.wounds },
  };
  delete creature.sheet;
  return { ...token, creature };
}
