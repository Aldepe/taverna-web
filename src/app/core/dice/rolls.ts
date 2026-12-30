import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { Api } from '../api/api';
import {
  chooseDice,
  countEvening,
  getDice,
  listRolls,
  rollDice,
  settleRoll,
} from '../api/functions';
import { Enamel, Portion, RollView, TallyResponse } from '../api/models';
import { isARoll, Live, LiveMessage } from '../live/live';
import { newId } from '../new-id';

/** How many come each time, and the most that are kept. */
const PAGE = 40;
const MOST = 400;

/** Everything that has been rolled in the campaign and that this person can see, from the oldest to the newest. */
@Injectable()
export class Rolls {
  private readonly api = inject(Api);
  private readonly campaign = inject(ActivatedRoute).snapshot.params['id'] as string;

  private readonly known = signal<readonly RollView[]>([]);
  private readonly mayBeMore = signal(true);
  private readonly colour = signal<Enamel | undefined>(undefined);

  readonly all = this.known.asReadonly();
  /** Whether there can be older ones. */
  readonly hasMore = this.mayBeMore.asReadonly();
  /** The enamel of the dice of this person. */
  readonly enamel = computed<Enamel>(() => this.colour() ?? 'RED');
  /** Somebody has just rolled, for whoever wants to see it roll and not only its result. */
  readonly news = new Subject<RollView>();

  private askedForColour = false;

  constructor() {
    const live = inject(Live);
    live.messages.subscribe((message) => this.hear(message));
    live.inside.subscribe(() => void this.load());
  }

  /** The ones that are still rolling. Whoever tells them has to keep the secret until they stop. */
  private readonly inTheAir = signal<ReadonlySet<string>>(new Set());
  readonly rolling = this.inTheAir.asReadonly();

  hide(roll: string): void {
    this.inTheAir.update((all) => new Set(all).add(roll));
  }

  reveal(roll: string): void {
    this.inTheAir.update((all) => new Set([...all].filter((each) => each !== roll)));
  }

  /** The last ones. What has been heard meanwhile is already in the answer, or comes after it. */
  private async load(): Promise<void> {
    try {
      const last = await this.api.invoke(listRolls, { campaign: this.campaign, limit: PAGE });
      const ids = new Set(last.map(({ id }) => id));
      this.mayBeMore.set(last.length === PAGE);
      this.known.update((before) => inOrder([...before.filter(({ id }) => !ids.has(id)), ...last]));
    } catch {
      // It is only a list to look at. The next time that it is inside it asks again.
    }
  }

  async older(): Promise<void> {
    const [first] = this.known();
    const { campaign } = this;
    const some = await this.api.invoke(listRolls, { campaign, limit: PAGE, before: first?.id });
    this.mayBeMore.set(some.length === PAGE);
    this.known.update((all) => inOrder([...some, ...all]));
  }

  private hear(message: LiveMessage): void {
    if (!isARoll(message)) {
      return;
    }
    const { roll } = message;
    this.known.update((all) =>
      message.type === 'ROLL'
        ? [...all.filter(({ id }) => id !== roll.id), roll].slice(-MOST)
        : all.map((each) => (each.id === roll.id ? roll : each)),
    );
    if (message.type === 'ROLL') {
      this.news.next(roll);
    }
  }

  /** Only some dice, for nobody in particular. Gives back the identifier of the roll. */
  async loose(
    formula: string,
    { label, secret = false, byHand }: { label?: string; secret?: boolean; byHand?: number } = {},
  ): Promise<string> {
    const id = newId();
    const body = { id, formula, label, secret, byHand };
    await this.api.invoke(rollDice, { campaign: this.campaign, body });
    return id;
  }

  /** How much of the damage gets to whoever it was for. Only the DM. */
  settle(roll: string, portion: Portion): Promise<void> {
    return this.api.invoke(settleRoll, { campaign: this.campaign, roll, body: { portion } });
  }

  // The dice of each person

  bringColour(): void {
    if (!this.askedForColour) {
      this.askedForColour = true;
      this.api.invoke(getDice, {}).then(
        ({ enamel }) => this.colour.set(enamel),
        () => (this.askedForColour = false),
      );
    }
  }

  async paint(enamel: Enamel): Promise<void> {
    await this.api.invoke(chooseDice, { body: { enamel } });
    this.colour.set(enamel);
  }

  /** What has come out to each one while a session was being played. */
  evening(session: string): Promise<TallyResponse[]> {
    return this.api.invoke(countEvening, { campaign: this.campaign, session });
  }
}

const inOrder = (rolls: RollView[]): RollView[] =>
  rolls.sort((one, other) => one.at.localeCompare(other.at));
