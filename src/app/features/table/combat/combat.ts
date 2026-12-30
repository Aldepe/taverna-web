import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { StateView, TokenView } from '../../../core/api/models';
import { AbilityKey } from '../../../core/heroes/words';
import { Table } from '../table';
import { without } from '../table-state';

/** Somebody in the order of a combat. */
export interface Fighter {
  token: TokenView;
  /** Missing until it is written down. */
  initiative?: number;
  playing: boolean;
  /** They have already played in this round. */
  done: boolean;
  /** Has the same initiative as the one before, so the DM can change their places. */
  ties: boolean;
}

/** Whether somebody gets all of a blow or half of it. */
export type Share = 'whole' | 'half';

/** What a spell or a monster does to several at once, and what they need to resist it. */
export interface Blow {
  label: string;
  save?: { key: AbilityKey; difficulty: number };
  /** Without it, they only resist something else. */
  damage?: { amount: number; type?: string; half: boolean; roll?: string };
}

/** The combat of the map that is open, as this person can see it, and what they can do in it. */
@Injectable()
export class Combat {
  private readonly table = inject(Table);

  readonly on = computed(() => !!this.table.combat());
  /** 0 while everybody writes their initiative down. */
  readonly round = computed(() => this.table.combat()?.round ?? 0);

  readonly order = computed<readonly Fighter[]>(() => {
    const [combat, tokens] = [this.table.combat(), this.table.tokens()];
    const fighters = combat?.fighters ?? [];
    const now = fighters.findIndex(({ token }) => token === combat?.playing);
    return fighters.flatMap(({ token: id, initiative }, i) => {
      const token = tokens.get(id);
      const ties = initiative !== undefined && fighters[i - 1]?.initiative === initiative;
      return token ? [{ token, initiative, playing: i === now, done: i < now, ties }] : [];
    });
  });

  /** Whether the first round can begin: without any initiative, nobody has a turn. */
  readonly ready = computed(() => this.order().some(({ initiative }) => initiative !== undefined));

  /** Nobody before the first turn, and also when whoever was playing is out of sight. */
  readonly playing = computed(() => this.order().find(({ playing }) => playing)?.token);

  private readonly turn = computed(() => `${this.round()} ${this.playing()?.id}`);
  /**
   * This person has ended the turn that is on the screen. If somebody that they cannot see plays next, it goes on being
   * there, but it is not their turn any more.
   */
  private readonly over = linkedSignal({ source: this.turn, computation: () => false });
  readonly isMyTurn = computed(() => {
    const playing = this.playing();
    return !!playing && this.table.isMine(playing) && !this.over();
  });
  readonly canPass = computed(() => this.table.dm() || this.isMyTurn());

  /** The ones of this person that are waiting for their initiative. */
  readonly waiting = computed(() =>
    this.order()
      .filter(({ token, initiative }) => initiative === undefined && this.table.isMine(token))
      .map(({ token }) => token),
  );

  /** What is going to happen to them, when it comes from a roll. */
  readonly blow = signal<Blow | undefined>(undefined);
  /** Who gets a blow that reaches several at once, and how much of it. Only while somebody is choosing. */
  readonly targets = signal<ReadonlyMap<string, Share> | undefined>(undefined);

  has(token: string): boolean {
    return !!this.table.combat()?.fighters.some((fighter) => fighter.token === token);
  }

  /** Whoever is already fighting stays as they are. */
  join(tokens: readonly string[]): Promise<boolean> {
    return this.table.fight({ type: 'JOIN_COMBAT', tokens: [...tokens] });
  }

  /** If it is undone, they go back to their place. */
  leave({ token, initiative }: Fighter): void {
    const { id } = token;
    void this.table.deed(
      () => this.table.fight({ type: 'LEAVE_COMBAT', token: id }, id),
      () => this.comeBack(id, initiative),
    );
  }

  /** Takes a token out of the map, and out of the combat if it was in it. */
  remove({ id }: TokenView): void {
    const fighter = this.order().find(({ token }) => token.id === id);
    if (!fighter) {
      this.table.remove(id);
      return;
    }
    void this.table.deed(
      () => this.table.takeAway(id),
      async () =>
        (await this.table.putDown(fighter.token)) && this.comeBack(id, fighter.initiative),
    );
  }

  private async comeBack(id: string, initiative?: number): Promise<boolean> {
    return (await this.join([id])) && (initiative === undefined || this.write(id, initiative));
  }

  playBefore(token: string, other: string): Promise<boolean> {
    return this.table.fight({ type: 'PLAY_BEFORE', token, other });
  }

  end(): Promise<boolean> {
    return this.table.fight({ type: 'END_COMBAT' });
  }

  write(token: string, value: number): Promise<boolean> {
    return this.table.fight({ type: 'WRITE_INITIATIVE', token, value }, token);
  }

  roll(token: string): Promise<boolean> {
    return this.table.fight({ type: 'ROLL_INITIATIVE', token }, token);
  }

  /** Pressing twice does not pass two turns, because each time says which one is over. */
  async next(): Promise<void> {
    const turn = this.turn();
    if ((await this.table.fight({ type: 'NEXT_TURN', ...this.now() })) && turn === this.turn()) {
      this.over.set(true);
    }
  }

  back(): Promise<boolean> {
    return this.table.fight({ type: 'PREVIOUS_TURN', ...this.now() });
  }

  private now(): { token?: string; round: number } {
    return { token: this.playing()?.id, round: this.round() };
  }

  /** How many turns of whoever suffers it a state has left. Without rounds, it stays until somebody takes it away. */
  turnsLeft({ lastRound }: StateView, token: string): number | undefined {
    if (lastRound === undefined) {
      return undefined;
    }
    const order = this.order();
    const place = order.findIndex((each) => each.token.id === token);
    const now = order.findIndex(({ playing }) => playing);
    return Math.max(1, lastRound - this.round() + (now >= 0 && place > now ? 1 : 0));
  }

  // A blow for several

  aim(): void {
    this.targets.set(new Map());
  }

  forget(): void {
    this.targets.set(undefined);
    this.blow.set(undefined);
  }

  /** One tap for all of it, another one for half, and the next one for nothing. */
  tap(token: string): void {
    const creature = this.table.tokens().get(token)?.creature;
    if (!creature?.health) {
      this.table.say(`${creature?.name} no tiene puntos de golpe apuntados.`);
      return;
    }
    const share = this.targets()?.get(token);
    this.choose(token, share === undefined ? 'whole' : share === 'whole' ? 'half' : undefined);
  }

  choose(token: string, share?: Share): void {
    this.targets.update(
      (targets) =>
        targets && (share ? new Map(targets).set(token, share) : without(targets, [token])),
    );
  }
}
