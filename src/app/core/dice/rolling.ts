import { inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Api } from '../api/api';
import { castSpell, rollForHero, rollForToken } from '../api/functions';
import {
  CastSpellRequest,
  Edge,
  HeroRequestView,
  HeroRollRequest,
  KnownSpellView,
  Payment,
  PieceRequest,
  RollKind,
  TokenRollRequest,
} from '../api/models';
import { Heroes } from '../heroes/heroes';
import { newId } from '../new-id';
import { Rolls } from './rolls';

/** What has to be said about a roll of a character. The rest is the same for all of them. */
export type HeroRoll = Partial<HeroRollRequest> & Pick<HeroRollRequest, 'kind' | 'key'>;
export type TokenRoll = Partial<TokenRollRequest> & Pick<TokenRollRequest, 'kind'>;

/** What is done to somebody. Everything else is for nobody in particular. */
const AIMED: readonly RollKind[] = ['ATTACK', 'DAMAGE', 'HEALING', 'TEMPORARY', 'EFFECT'];

/** Whoever is rolling with real dice has to say what has come out. */
export interface ByHand {
  /** What it is for, and what has to be rolled for each part. */
  what: string;
  parts: readonly { dice: string; type?: string }[];
  /** With nothing, they have thought better of it. */
  answer: (numbers?: number[]) => void;
}

/**
 * How this person is going to roll the next time: with advantage, in secret, with real dice. Whatever is touched in a
 * sheet comes here, and the server is the one that throws the dice.
 */
@Injectable()
export class Rolling {
  private readonly api = inject(Api);
  private readonly heroes = inject(Heroes);
  private readonly rolls = inject(Rolls);
  private readonly campaign = inject(ActivatedRoute).snapshot.params['id'] as string;

  /** It is only for the next one. The sheet already knows about the ones that they always have. */
  readonly edge = signal<Edge>('NONE');
  /** Only the DM can. It stays until they change it. */
  readonly secret = signal(false);
  /** They have some on the table, and only want to write down what comes out. */
  readonly byHand = signal(false);
  /** Something to add to the next one, such as the die of a bard. */
  readonly extra = signal(0);
  /** What they are being asked for, when they roll with real dice. */
  readonly question = signal<ByHand | undefined>(undefined);
  /** Whoever the next blow is for: a token of the map. */
  readonly target = signal<string | undefined>(undefined);
  /** The last spell, and the slot that has paid for it. Its damage comes later, if it hits. */
  readonly casting = signal<{ spell: string; slot?: number } | undefined>(undefined);

  private next() {
    const [edge, bonus] = [this.edge(), this.extra() || undefined];
    this.edge.set('NONE');
    this.extra.set(0);
    return { id: newId(), edge, bonus };
  }

  /** With the numbers of a sheet. The parts are only to ask for them, when the dice are real. */
  async roll(
    hero: string,
    roll: HeroRoll,
    what: string,
    parts: ByHand['parts'] = [{ dice: '1d20' }],
  ): Promise<void> {
    const numbers = await this.numbers(what, parts);
    if (numbers) {
      const { campaign } = this;
      const body: HeroRollRequest = {
        ...this.next(),
        secret: this.secret() || undefined,
        target: this.targetOf(roll.kind),
        byHand: numbers.length ? numbers : undefined,
        ...roll,
      };
      await this.api.invoke(rollForHero, { campaign, hero, body });
    }
  }

  async cast(
    hero: string,
    spell: string,
    payment: Payment,
    { slot, ...ask }: { slot?: number; what: string; parts: ByHand['parts'] },
  ): Promise<void> {
    const numbers = await this.numbers(ask.what, ask.parts);
    if (numbers) {
      const body: CastSpellRequest = {
        ...this.next(),
        ...{ spell, payment, slot },
        secret: this.secret() || undefined,
        target: this.target(),
        byHand: numbers.length ? numbers : undefined,
      };
      await this.api.invoke(castSpell, { campaign: this.campaign, hero, body });
    }
  }

  /** What a spell does once it has hit. */
  hurtWith(
    hero: string,
    { key, name }: Pick<KnownSpellView, 'key' | 'name'>,
    parts: ByHand['parts'],
    critical = false,
  ): Promise<void> {
    const casting = this.casting();
    const slot = casting?.spell === key ? casting.slot : undefined;
    return this.roll(hero, { kind: 'DAMAGE', key, slot, critical }, name, parts);
  }

  /** For somebody without a sheet, such as a monster. Whoever asks for it says the numbers. */
  async rollFor(map: string, token: string, roll: TokenRoll, what: string): Promise<void> {
    const parts = roll.pieces?.map(({ formula, type }) => ({ dice: formula, type }));
    const numbers = await this.numbers(what, parts ?? [{ dice: '1d20' }]);
    if (numbers) {
      const { id, edge, bonus = 0 } = this.next();
      const added = roll.bonus === undefined ? undefined : roll.bonus + bonus;
      const body: TokenRollRequest = {
        ...{ id, edge, critical: false, secret: this.secret() },
        target: this.targetOf(roll.kind),
        byHand: numbers.length ? numbers : undefined,
        ...roll,
        bonus: added,
      };
      await this.api.invoke(rollForToken, { campaign: this.campaign, map, token, body });
    }
  }

  private targetOf(kind: RollKind): string | undefined {
    return AIMED.includes(kind) ? this.target() : undefined;
  }

  /** Only some dice. The advantage waits for the next die of twenty. */
  async loose(written: string, label?: string): Promise<void> {
    const formula = withEdge(formulaOf(written), this.edge());
    const numbers = await this.numbers(label ?? formula, [{ dice: formula }]);
    if (numbers) {
      if (formula !== formulaOf(written)) {
        this.edge.set('NONE');
      }
      await this.rolls.loose(formula, { label, secret: this.secret(), byHand: numbers[0] });
    }
  }

  /** What the DM has asked for. */
  async answer(request: HeroRequestView, hero: string, what: string): Promise<void> {
    const numbers = await this.numbers(what, [{ dice: '1d20' }]);
    if (numbers) {
      await this.heroes.answer(request.id, { ...this.next(), hero, byHand: numbers[0] });
    }
  }

  /** What the real dice say, none when they are not real, or nothing at all when somebody has thought better of it. */
  private async numbers(what: string, parts: ByHand['parts']): Promise<number[] | undefined> {
    if (!this.byHand() || !parts.length) {
      return [];
    }
    const numbers = await new Promise<number[] | undefined>((answer) =>
      this.question.set({ what, parts, answer }),
    );
    this.question.set(undefined);
    return numbers;
  }
}

const ONE_TWENTY = /(^|[+-])1?d20(?![\dk])/i;

export const withEdge = (formula: string, edge: Edge): string =>
  edge === 'NONE'
    ? formula
    : formula.replace(ONE_TWENTY, `$12d20k${edge === 'ADVANTAGE' ? 'h' : 'l'}1`);

/** A formula as the server wants it, from how it is written in a text: "2d6 + 3". */
export const formulaOf = (text: string): string => text.replaceAll('−', '-').replace(/\s/g, '');

export const pieceOf = (formula: string, type?: string): PieceRequest => ({
  formula: formulaOf(formula),
  type,
});
