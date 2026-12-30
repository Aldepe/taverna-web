import { computed, effect, inject, Injectable, resource, signal, untracked } from '@angular/core';
import {
  BelongingView,
  BuildView,
  CreatureView,
  EmblemView,
  EntryRowView,
  EntryView,
  HeroNumbersView,
  KitView,
  ThingView,
} from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { Characters } from '../../core/heroes/characters';
import { byWeight } from '../../core/heroes/features';
import { Heroes, NO_EMBLEM } from '../../core/heroes/heroes';
import { ABILITY_KEYS, AbilityKey, EMPTY_PURSE } from '../../core/heroes/words';
import { newId } from '../../core/new-id';
import { Session } from '../../core/session/session';
import { Story } from '../../core/story/story';

export type Step =
  'class' | 'species' | 'background' | 'scores' | 'choices' | 'spells' | 'things' | 'name';

/** How the six scores are decided. */
export type Method = 'usual' | 'dice' | 'points' | 'hand';

/** Of the three first questions, whose answers are entries of the catalogue. */
export type Part = 'class' | 'species' | 'background';

interface Draft {
  step: Step;
  name: string;
  emblem?: EmblemView;
  owner?: string;
  /** Somebody who was already at the table, but without a sheet. */
  creature?: string;
  method: Method;
  build: BuildView;
  /** Which kit of the class and which one of the background. */
  kits: { class?: number; background?: number };
}

export const NOTHING_CHOSEN: BuildView = {
  ...{ levels: [], scores: {}, picks: {}, things: [], traits: [], adjustments: [] },
  ...{ biography: {}, purse: EMPTY_PURSE },
};

const EMPTY: Draft = { step: 'class', name: '', method: 'usual', build: NOTHING_CHOSEN, kits: {} };

/** How long to wait after the last change to ask for the numbers, in milliseconds. */
const PAUSE = 120;
const WEAPON = /MELEE|RANGED/;
const ARMOR = /ARMOR|SHIELD/;

/**
 * A character that is being made. Nobody else sees it until it is finished, so it is only in this browser, and it is
 * still there if somebody closes the page in the middle. The numbers come from the server, which does not keep it.
 */
@Injectable()
export class Making {
  private readonly heroes = inject(Heroes);
  private readonly catalogue = inject(Catalogue);
  private readonly story = inject(Story);
  private readonly characters = inject(Characters);
  private readonly me = inject(Session).account;
  private readonly memory = `hero-${this.story.campaign}`;

  private readonly draft = signal<Draft>(remembered(this.memory));
  readonly step = computed(() => this.draft().step);
  readonly name = computed(() => this.draft().name);
  readonly owner = computed(() => this.draft().owner);
  readonly method = computed(() => this.draft().method);
  readonly build = computed(() => this.draft().build);
  readonly kits = computed(() => this.draft().kits);
  /** The ones of this person who are already at the table, and nobody has written their sheet yet. */
  readonly atTheTable = computed(() => {
    const owner = this.story.dm() ? this.owner() : this.me()?.id;
    const companions = new Set(
      this.heroes.all().flatMap(({ whole }) => whole?.companions.map(({ id }) => id) ?? []),
    );
    return [...this.characters.all().values()].filter(
      (each) => owner && each.owner === owner && !each.hasSheet && !companions.has(each.id),
    );
  });
  /** Which one of them it is. Otherwise it is somebody new. */
  readonly same = computed(() => this.atTheTable().find(({ id }) => id === this.draft().creature));

  private readonly answer = resource({
    params: () => this.build(),
    loader: async ({ params, abortSignal }) => {
      await new Promise((done) => setTimeout(done, PAUSE));
      return abortSignal.aborted ? undefined : this.heroes.reckon(params);
    },
  });
  private readonly last = signal<HeroNumbersView | undefined>(undefined);
  /** The ones before stay while the next ones are on their way. */
  readonly numbers = this.last.asReadonly();
  readonly problem = computed(() => this.answer.error());

  readonly heroClass = computed(() => this.catalogue.entry(this.build().levels[0]?.class ?? ''));
  readonly species = computed(() => this.catalogue.entry(this.build().species ?? ''));
  readonly background = computed(() => this.catalogue.entry(this.build().background ?? ''));
  /** Until somebody chooses another one, it is the one of the class. */
  readonly emblem = computed<EmblemView>(() => {
    const [own, entry] = [this.draft().emblem, this.heroClass()];
    return own ?? (entry ? emblemOf(entry) : NO_EMBLEM);
  });

  readonly decisions = computed(() => {
    const all = this.numbers()?.decisions ?? [];
    const { picks } = this.build();
    // What has just been picked does not wait for the server.
    return all.map((each) => ({ ...each, picked: picks[each.path] ?? [] }));
  });
  readonly raises = computed(() =>
    this.decisions().filter(({ of, kind }) => of === 'INCREASE' && kind === 'BACKGROUND'),
  );
  readonly spells = computed(() =>
    this.decisions().filter(({ of, amount }) => of === 'SPELL' && amount),
  );
  readonly choices = computed(() =>
    byWeight(this.decisions()).filter(
      (each) =>
        each.amount && each.of !== 'SPELL' && !this.raises().some(({ path }) => path === each.path),
    ),
  );
  /** Whoever does not cast spells does not have to answer about them. */
  readonly steps = computed<Step[]>(() => [
    ...(['class', 'species', 'background', 'scores', 'choices'] as const),
    ...(this.spells().length || this.step() === 'spells' ? (['spells'] as const) : []),
    ...(['things', 'name'] as const),
  ]);

  constructor() {
    effect(() => {
      if (this.answer.hasValue() && this.answer.value()) {
        this.last.set(this.answer.value());
      }
    });
    effect(() => remember(this.memory, this.draft()));
    effect(() => {
      const { levels, species, background } = this.build();
      [levels[0]?.class, species, background].forEach((id) => this.catalogue.bring(id));
    });
    // Everybody begins with the level of the group, also when it goes up in the meantime.
    effect(() => {
      const level = this.heroes.level();
      const { levels } = untracked(this.build);
      if (levels.length && levels.length !== level) {
        this.change({ levels: Array.from({ length: level }, (_, i) => levels[i] ?? levels[0]) });
      }
    });
    effect(() => {
      const [entry, build] = [this.background(), untracked(this.build)];
      if (
        entry?.background &&
        !Object.keys(build.picks).some((path) => path.startsWith(entry.id))
      ) {
        untracked(() => this.raise(entry));
      }
    });
  }

  private write(change: Partial<Draft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  private change(change: Partial<BuildView>): void {
    this.write({ build: { ...this.build(), ...change } });
  }

  go(step: Step): void {
    this.write({ step });
  }

  next(): void {
    const steps = this.steps();
    this.go(steps[Math.min(steps.length - 1, steps.indexOf(this.step()) + 1)]);
  }

  chosen(part: Part): string | undefined {
    const { levels, species, background } = this.build();
    return { class: levels[0]?.class, species, background }[part];
  }

  /** What had been chosen about the other one does not matter any more. */
  async choose(part: Part, { id }: Pick<EntryRowView, 'id'>): Promise<void> {
    const before = this.chosen(part);
    if (before === id) {
      return;
    }
    const picks = Object.fromEntries(
      Object.entries(this.build().picks).filter(([path]) => !before || !path.startsWith(before)),
    );
    if (part === 'class') {
      const levels = Array.from({ length: this.heroes.level() }, () => ({ class: id }));
      this.change({ levels, picks });
      const entry = await this.catalogue.read(id);
      if (this.chosen('class') === id && this.method() === 'usual') {
        this.score(entry?.heroClass?.scores);
      }
    } else {
      this.change({ [part]: id, picks });
    }
    await this.take(part, 0);
  }

  pick(path: string, values: string[]): void {
    this.change({ picks: { ...this.build().picks, [path]: values } });
  }

  // The scores

  score(scores: readonly number[] | undefined): void {
    if (scores?.length) {
      const six = Object.fromEntries(ABILITY_KEYS.map((key, i) => [key, scores[i]]));
      this.change({ scores: six });
    }
  }

  scoreOf(ability: AbilityKey, score: number): void {
    this.change({ scores: { ...this.build().scores, [ability]: score } });
  }

  swap(one: AbilityKey, other: AbilityKey): void {
    const { scores } = this.build();
    this.change({
      scores: { ...scores, [one]: scores[other] ?? 10, [other]: scores[one] ?? 10 },
    });
  }

  use(method: Method): void {
    this.write({ method });
    if (method === 'usual') {
      this.score(this.heroClass()?.heroClass?.scores);
    } else if (method === 'points') {
      this.score([8, 8, 8, 8, 8, 8]);
    }
  }

  /** Two points to what the class needs the most, and one to the next one. */
  private raise({ id, background }: EntryView): void {
    const useful = this.heroClass()?.heroClass?.primary ?? [];
    const can = background!.abilities.length ? background!.abilities : ABILITY_KEYS;
    const inOrder = [...can].sort(
      (one, other) =>
        Number(useful.includes(other)) - Number(useful.includes(one)) ||
        Number(other === 'CONSTITUTION') - Number(one === 'CONSTITUTION'),
    );
    this.pick(`${id}/abilities`, [inOrder[0], inOrder[0], inOrder[1]]);
  }

  // What they begin with

  /** One of the things that the class or the background gives. Another one takes its place. */
  async take(part: Part, place: number): Promise<void> {
    if (part === 'species') {
      return;
    }
    const kits = { ...this.kits(), [part]: place };
    this.write({ kits });
    const some = await Promise.all(
      (['class', 'background'] as const).map(async (each) => {
        const entry = await this.catalogue.read(this.chosen(each));
        return (entry?.heroClass ?? entry?.background)?.kits[kits[each] ?? 0];
      }),
    );
    const names = await this.namesOf(some);
    const things = some.flatMap((kit) => kit?.things ?? []).map((it) => belonging(it, names));
    const gold = some.reduce((all, kit) => all + (kit?.gold ?? 0), 0);
    // Two shields would be too many, and one of the weapons is enough to begin.
    const isFirst = (it: BelongingView, i: number) => {
      const kind = kindOf(names.get(it.entry!));
      return !!kind && things.findIndex((other) => kindOf(names.get(other.entry!)) === kind) === i;
    };
    if (kits === this.kits() || JSON.stringify(kits) === JSON.stringify(this.kits())) {
      this.change({
        things: things.map((it, i) => ({ ...it, inUse: isFirst(it, i) })),
        purse: { ...EMPTY_PURSE, gold },
      });
    }
  }

  private async namesOf(kits: readonly (KitView | undefined)[]) {
    const ids = new Set(kits.flatMap((kit) => kit?.things ?? []).map(({ thing }) => thing));
    const rows = ids.size ? await this.catalogue.look({ kinds: ['EQUIPMENT'] }) : [];
    return new Map(rows.filter(({ id }) => ids.has(id)).map((row) => [row.id, row]));
  }

  // Who they are

  call(name: string): void {
    this.write({ name });
  }

  draw(emblem: EmblemView): void {
    this.write({ emblem });
  }

  give(owner?: string): void {
    this.write({ owner });
  }

  /** So that nobody is twice at the table. A second time, it is somebody new again. */
  be({ id, name }: CreatureView): void {
    this.write(this.same()?.id === id ? { creature: undefined } : { creature: id, name });
  }

  tell(line: string, text: string): void {
    const others = Object.entries(this.build().biography).filter(([each]) => each !== line);
    const lines = text.trim() ? [...others, [line, text]] : others;
    this.change({ biography: Object.fromEntries(lines) as Record<string, string> });
  }

  /** From now on it is in the campaign, for everybody. */
  async finish(): Promise<string> {
    const { name, owner, build } = this.draft();
    const hero = { name: name.trim(), emblem: this.emblem(), owner, build };
    const id = await this.heroes.create(hero, this.same()?.id);
    this.forget();
    return id;
  }

  forget(): void {
    this.last.set(undefined);
    this.draft.set(EMPTY);
  }

  readonly isEmpty = computed(() => !this.build().levels.length && !this.name());
}

/** What goes in the hand, what goes on the body and what is a shield. */
function kindOf(row?: EntryRowView): string {
  const category = row?.equipment?.category ?? '';
  if (WEAPON.test(category)) {
    return 'weapon';
  }
  return ARMOR.test(category) ? (category === 'SHIELD' ? 'shield' : 'armor') : '';
}

const belonging = (
  { thing, count, name }: ThingView,
  names: ReadonlyMap<string, EntryRowView>,
): BelongingView => ({
  ...{ id: newId(), entry: thing, name: name ?? names.get(thing)?.name ?? 'Algo', count },
  ...{ inUse: false, attuned: false, bonus: 0 },
});

function remembered(what: string): Draft {
  try {
    const draft = JSON.parse(localStorage.getItem(what) ?? 'null') as Draft | null;
    return draft?.build ? { ...EMPTY, ...draft } : EMPTY;
  } catch {
    return EMPTY;
  }
}

function remember(what: string, draft: Draft): void {
  try {
    localStorage.setItem(what, JSON.stringify(draft));
  } catch {
    // It lasts until the page is closed.
  }
}
