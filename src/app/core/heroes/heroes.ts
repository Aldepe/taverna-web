import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { Api } from '../api/api';
import {
  answerRollRequest,
  askForRolls,
  bringCompanion,
  closeRollRequest,
  comeBack,
  deleteHero,
  getHero,
  giveToHero,
  grantLevel,
  grantPartyLevel,
  listBeasts,
  listHeroes,
  listRollRequests,
  playHero,
  putPortrait,
  reckonHero,
  restHero,
  sendCompanionAway,
  takePortraitAway,
  turnInto,
  writeHero,
} from '../api/functions';
import {
  AnswerRollRequest,
  AskForRollsRequest,
  BeastView,
  BuildView,
  EmblemView,
  GiftMessage,
  GiftRequest,
  HeroMessage,
  HeroNumbersView,
  HeroRequestView,
  HeroView,
  PlayHeroRequest,
  WholeHeroView,
} from '../api/models';
import { isAboutTheHeroes, Live, LiveMessage } from '../live/live';
import { newId } from '../new-id';
import { isACut, reasonOf } from '../problems/problems';
import { Session } from '../session/session';
import { Story } from '../story/story';
import { Characters } from './characters';

/** A character that this person can see whole. */
export type OwnHero = HeroView & { whole: WholeHeroView };

/** What is saved of a character each time that it is written. */
export interface Written {
  name: string;
  emblem: EmblemView;
  build: BuildView;
  owner?: string;
}

const AGAIN = 2_500;

/** The medal of whoever does not have one yet. */
export const NO_EMBLEM: EmblemView = { drawing: 'person', enamel: 'BLUE' };

/**
 * The characters that have a sheet. This person gets all of the ones that are theirs, and of the others only the class
 * and the level. The numbers are never worked out here: whatever is chosen goes to the server, and it answers with them.
 */
@Injectable()
export class Heroes {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  private readonly characters = inject(Characters);
  private readonly account = inject(Session).account;
  private readonly campaign = inject(ActivatedRoute).snapshot.params['id'] as string;

  private readonly known = signal<ReadonlyMap<string, HeroView> | undefined>(undefined);
  private readonly granted = signal(1);
  private readonly asked = signal<readonly HeroRequestView[]>([]);

  readonly ready = computed(() => !!this.known());
  readonly all = computed(() => [...(this.known() ?? new Map<string, HeroView>()).values()]);
  /** The one that the DM has granted to the group. */
  readonly level = this.granted.asReadonly();
  /** The ones that this person plays with. The DM sees all of them whole, and that does not make them theirs. */
  readonly mine = computed(() =>
    this.all().filter(
      (hero): hero is OwnHero =>
        !!hero.whole && this.characters.of(hero.id)?.owner === this.account()?.id,
    ),
  );
  /** What the DM has asked for and is still waiting for. */
  readonly requests = this.asked.asReadonly();
  /** Somebody has got something, to show it and not only to have it. */
  readonly gifts = new Subject<GiftMessage>();

  private heard?: HeroMessage[];
  private loads = 0;

  constructor() {
    const live = inject(Live);
    live.messages.subscribe((message) => this.hear(message));
    live.inside.subscribe(() => void this.load());
  }

  of(id: string): HeroView | undefined {
    return this.known()?.get(id);
  }

  /** Whether this person can change it. */
  whole(id: string): OwnHero | undefined {
    const hero = this.of(id);
    return hero?.whole ? (hero as OwnHero) : undefined;
  }

  private async load(): Promise<void> {
    const load = ++this.loads;
    const heard: HeroMessage[] = (this.heard = this.heard ?? []);
    const { campaign } = this;
    try {
      const [party, requests] = await Promise.all([
        this.api.invoke(listHeroes, { campaign }),
        this.api.invoke(listRollRequests, { campaign }),
      ]);
      if (load === this.loads) {
        this.known.set(new Map(party.heroes.map((hero) => [hero.id, hero])));
        this.granted.set(party.level);
        this.asked.set(requests);
        this.heard = undefined;
        heard.forEach((message) => this.understand(message));
      }
    } catch (problem) {
      if (load === this.loads && isACut(problem)) {
        setTimeout(() => load === this.loads && void this.load(), AGAIN);
      }
    }
  }

  private hear(message: LiveMessage): void {
    if (!isAboutTheHeroes(message)) {
      return;
    }
    if (this.heard) {
      this.heard.push(message);
    } else {
      this.understand(message);
    }
  }

  private understand(message: HeroMessage): void {
    switch (message.type) {
      case 'HERO':
        this.keep(message.hero);
        break;
      case 'HERO_GONE':
        this.known.update((all) => new Map([...(all ?? [])].filter(([id]) => id !== message.hero)));
        break;
      case 'COMPANION_GONE': {
        const hero = this.whole(message.hero);
        if (hero) {
          const companions = hero.whole.companions.filter(({ id }) => id !== message.companion);
          this.keep({ ...hero, whole: { ...hero.whole, companions } });
        }
        break;
      }
      case 'PARTY_LEVEL':
        this.granted.set(message.level);
        break;
      case 'GIFT':
        this.gifts.next(message);
        break;
      case 'REQUEST': {
        const { request } = message;
        const others = this.asked().filter(({ id }) => id !== request.id);
        const isStillHere = request.whole ?? request.waiting.length;
        this.asked.set(isStillHere ? [...others, request] : others);
        break;
      }
      case 'REQUEST_GONE':
        this.asked.update((all) => all.filter(({ id }) => id !== message.request));
    }
  }

  private keep(hero: HeroView): void {
    this.known.update((all) => new Map(all).set(hero.id, hero));
  }

  // What they are

  /** What the numbers would be, without saving anything. */
  reckon(build: BuildView): Promise<HeroNumbersView> {
    return this.api.invoke(reckonHero, { campaign: this.campaign, body: build });
  }

  /** Gives back the identifier of the new one. */
  async create(hero: Written, id = newId()): Promise<string> {
    const { campaign } = this;
    await this.api.invoke(writeHero, { campaign, hero: id, body: { ...hero, version: 0 } });
    return id;
  }

  /**
   * Changes something of what has been chosen. Several changes in a row go one after the other, each one over what the
   * last one left.
   */
  write(id: string, how: (hero: Written) => Partial<Written>): Promise<void> {
    return this.story.save(`hero ${id}`, async () => {
      try {
        await this.writeOver(id, how);
      } catch (problem) {
        // Somebody has been quicker, in another window. What was asked for is done on top of that.
        if (reasonOf(problem) !== 'HERO_CHANGED') {
          throw problem;
        }
        await this.again(id);
        await this.writeOver(id, how);
      }
    });
  }

  private async writeOver(id: string, how: (hero: Written) => Partial<Written>): Promise<void> {
    const [hero, creature] = [this.whole(id), this.characters.of(id)];
    if (!hero || !creature) {
      return;
    }
    const { build, version } = hero.whole;
    const { name, emblem = NO_EMBLEM, owner } = creature;
    const now = { name, emblem, owner, build };
    const next = { ...now, ...how(now) };
    const { campaign } = this;
    await this.api.invoke(writeHero, { campaign, hero: id, body: { ...next, version } });
    // The numbers come in a message, but the next change cannot wait for them.
    const after = this.whole(id);
    if (after?.whole.version === version) {
      this.keep({ ...after, whole: { ...after.whole, build: next.build, version: version + 1 } });
    }
  }

  build(id: string, how: (build: BuildView) => Partial<BuildView>): Promise<void> {
    return this.write(id, ({ build }) => ({ build: { ...build, ...how(build) } }));
  }

  /** As it is in the server, for example because it has changed in another window. */
  async again(id: string): Promise<void> {
    this.keep(await this.api.invoke(getHero, { campaign: this.campaign, hero: id }));
  }

  delete(hero: string): Promise<void> {
    return this.api.invoke(deleteHero, { campaign: this.campaign, hero });
  }

  async putPortrait(hero: string, image: Blob): Promise<void> {
    await this.api.invoke(putPortrait, { campaign: this.campaign, hero, body: { image } });
  }

  takePortraitAway(hero: string): Promise<void> {
    return this.api.invoke(takePortraitAway, { campaign: this.campaign, hero });
  }

  // What happens to them

  /** What has been spent. What is not said stays as it was. */
  play(hero: string, change: PlayHeroRequest): Promise<void> {
    return this.api.invoke(playHero, { campaign: this.campaign, hero, body: change });
  }

  rest(hero: string, kind: 'SHORT' | 'LONG'): Promise<void> {
    return this.api.invoke(restHero, { campaign: this.campaign, hero, body: { kind } });
  }

  // Forms and companions

  /** Only the animals of the books, and up to a challenge. */
  beasts(text: string, upTo: number): Promise<BeastView[]> {
    return this.api.invoke(listBeasts, { campaign: this.campaign, text, upTo });
  }

  turnInto(hero: string, beast: string): Promise<void> {
    return this.api.invoke(turnInto, { campaign: this.campaign, hero, body: { beast } });
  }

  comeBack(hero: string): Promise<void> {
    return this.api.invoke(comeBack, { campaign: this.campaign, hero });
  }

  bringCompanion(hero: string, entry: string, name?: string): Promise<void> {
    const body = { id: newId(), entry, name };
    return this.api.invoke(bringCompanion, { campaign: this.campaign, hero, body });
  }

  sendCompanionAway(hero: string, companion: string): Promise<void> {
    return this.api.invoke(sendCompanionAway, { campaign: this.campaign, hero, companion });
  }

  // What only the DM does

  grant(level: number, hero?: string): Promise<void> {
    const { campaign } = this;
    return hero
      ? this.api.invoke(grantLevel, { campaign, hero, body: { level } })
      : this.api.invoke(grantPartyLevel, { campaign, body: { level } });
  }

  give(hero: string, gift: GiftRequest): Promise<void> {
    return this.api.invoke(giveToHero, { campaign: this.campaign, hero, body: gift });
  }

  async ask(question: Omit<AskForRollsRequest, 'id'>): Promise<string> {
    const id = newId();
    await this.api.invoke(askForRolls, { campaign: this.campaign, body: { ...question, id } });
    return id;
  }

  close(request: string): Promise<void> {
    return this.api.invoke(closeRollRequest, { campaign: this.campaign, request });
  }

  answer(request: string, answer: AnswerRollRequest): Promise<void> {
    return this.api.invoke(answerRollRequest, { campaign: this.campaign, request, body: answer });
  }
}
