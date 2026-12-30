import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Api } from '../api/api';
import {
  addEnemy,
  bringEnemies,
  changeEnemy,
  getEncounter,
  placeEnemy,
  removeEnemy,
  setLair,
  setParty,
} from '../api/functions';
import {
  AddEnemyRequest,
  ArrivalsRequest,
  ChangeEnemyRequest,
  EncounterView,
  EnemyView,
  SpotView,
} from '../api/models';
import { isAboutAnEncounter, Live } from '../live/live';
import { newId } from '../new-id';
import { Story } from '../story/story';

type How = (encounter: EncounterView) => EncounterView;

/** Of the same enemy. */
export const MOST = 40;

const isAsInTheBook = ({ person, name, monsterName, hitPoints, armorClass }: EnemyView) =>
  !person && name === monsterName && hitPoints === undefined && armorClass === undefined;

/**
 * Who is waiting in each encounter. Only the DM has them. What the DM changes is on the screen at once, and until the
 * server has all of it, whatever it says is old.
 */
@Injectable()
export class Encounters {
  private readonly api = inject(Api);
  private readonly story = inject(Story);
  private readonly campaign = this.story.campaign;

  private readonly all = signal<ReadonlyMap<string, EncounterView>>(new Map());
  private readonly saving = new Map<string, number>();
  private readonly memory = `encounter-${this.campaign}`;
  private readonly chosen = signal(remembered(this.memory));

  constructor() {
    const live = inject(Live);
    live.messages.subscribe((message) => {
      if (isAboutAnEncounter(message)) {
        this.keep(message.encounter);
      }
    });
    // After a cut, anything can have happened.
    live.inside.subscribe(() => [...this.all().keys()].forEach((page) => void this.ask(page)));
    effect(() => {
      const chosen = this.chosen();
      if (chosen && this.story.ready() && !this.story.known().has(chosen)) {
        untracked(() => this.prepare());
      }
    });
  }

  /** The one that the DM is putting monsters in from the bestiary. */
  readonly current = this.chosen.asReadonly();

  prepare(page?: string): void {
    this.chosen.set(page);
    remember(this.memory, page);
  }

  of(page: string | undefined): EncounterView | undefined {
    return this.all().get(page ?? '');
  }

  /** Asks for it if it is not here. */
  bring(page: string | undefined): void {
    if (page && !untracked(this.all).has(page)) {
      void this.ask(page);
    }
  }

  private async ask(page: string): Promise<void> {
    try {
      this.keep(await this.api.invoke(getEncounter, { campaign: this.campaign, encounter: page }));
    } catch {
      // The page says by itself that it is not there, and after a cut it is asked for again.
    }
  }

  private keep(encounter: EncounterView): void {
    if (!this.saving.get(encounter.page)) {
      this.all.update((all) => new Map(all).set(encounter.page, encounter));
    }
  }

  // What can be changed

  setParty(page: string, characters: number, level: number): Promise<void> {
    return this.change(
      page,
      (it) => ({ ...it, characters, level }),
      () => this.api.invoke(setParty, { ...this.at(page), body: { characters, level } }),
    );
  }

  /** What each one is worth can change with it, and only the server knows that. */
  setLair(page: string, inLair: boolean): Promise<void> {
    return this.change(
      page,
      (it) => ({ ...it, inLair }),
      () => this.api.invoke(setLair, { ...this.at(page), body: { inLair } }),
    );
  }

  /**
   * A monster, or somebody of the story who has the numbers of one. If there were already some like it, now there is one
   * more, and of a person there is only one.
   */
  async add(page: string, kind: AddEnemyRequest['kind'], who: string): Promise<void> {
    if (!this.of(page)) {
      await this.ask(page);
    }
    const same = this.of(page)?.enemies.find((enemy) =>
      kind === 'PERSON' ? enemy.person === who : enemy.monster === who && isAsInTheBook(enemy),
    );
    if (same && kind === 'PERSON') {
      return;
    }
    if (same && same.count < MOST) {
      await this.edit(page, same, { count: same.count + 1 });
      return;
    }
    await this.change(
      page,
      (it) => it,
      () => this.api.invoke(addEnemy, { ...this.at(page), body: { id: newId(), kind, who } }),
    );
  }

  edit(page: string, enemy: EnemyView, change: Partial<ChangeEnemyRequest>): Promise<void> {
    const { name, count, hitPoints, armorClass } = { ...enemy, ...change };
    const body = { name, count, hitPoints, armorClass };
    return this.change(page, changing(enemy, body), () =>
      this.api.invoke(changeEnemy, { ...this.at(page), enemy: enemy.id, body }),
    );
  }

  /** All the places where these ones wait. */
  place(page: string, enemy: EnemyView, spots: SpotView[]): Promise<void> {
    return this.change(page, changing(enemy, { spots }), () =>
      this.api.invoke(placeEnemy, { ...this.at(page), enemy: enemy.id, body: { spots } }),
    );
  }

  remove(page: string, enemy: string): Promise<void> {
    return this.change(
      page,
      (it) => ({ ...it, enemies: it.enemies.filter(({ id }) => id !== enemy) }),
      () => this.api.invoke(removeEnemy, { ...this.at(page), enemy }),
    );
  }

  /** Puts them on a map, each one with its numbers. */
  bringTo(map: string, body: ArrivalsRequest): Promise<void> {
    return this.api.invoke(bringEnemies, { campaign: this.campaign, map, body });
  }

  private at(page: string) {
    return { campaign: this.campaign, encounter: page };
  }

  private async change(page: string, how: How, work: () => Promise<void>): Promise<void> {
    const about = `encounter ${page}`;
    this.saving.set(page, (this.saving.get(page) ?? 0) + 1);
    this.all.update((all) => {
      const encounter = all.get(page);
      return encounter ? new Map(all).set(page, how(encounter)) : all;
    });
    try {
      await this.story.save(about, work);
    } finally {
      this.saving.set(page, this.saving.get(page)! - 1);
      if (!this.saving.get(page)) {
        // Whatever was refused is not on the screen any more.
        this.story.forget(about);
        await this.ask(page);
      }
    }
  }
}

const changing =
  ({ id }: EnemyView, change: Partial<EnemyView>): How =>
  (encounter) => ({
    ...encounter,
    enemies: encounter.enemies.map((each) => (each.id === id ? { ...each, ...change } : each)),
  });

function remembered(what: string): string | undefined {
  try {
    return localStorage.getItem(what) ?? undefined;
  } catch {
    return undefined;
  }
}

function remember(what: string, value?: string): void {
  try {
    if (value) {
      localStorage.setItem(what, value);
    } else {
      localStorage.removeItem(what);
    }
  } catch {
    // It lasts until the page is closed.
  }
}
