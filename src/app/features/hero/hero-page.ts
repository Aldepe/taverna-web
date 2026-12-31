import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { EmblemView, KnownSpellView } from '../../core/api/models';
import { Characters } from '../../core/heroes/characters';
import { byWeight } from '../../core/heroes/features';
import { Heroes, NO_EMBLEM } from '../../core/heroes/heroes';
import { BIOGRAPHY, classesOf, lineOf } from '../../core/heroes/words';
import { Story } from '../../core/story/story';
import { Icon } from '../../shared/codex/icon';
import { Portrait } from '../../shared/codex/portrait';
import { Confirmation } from '../../shared/dialog/confirmation';
import { Dialog } from '../../shared/dialog/dialog';
import { Line } from '../../shared/forms/line';
import { Decision } from '../../shared/hero/decision/decision';
import { HeroAbilities } from '../../shared/hero/hero-abilities';
import { HeroAttacks } from '../../shared/hero/hero-attacks';
import { HeroCompanions } from '../../shared/hero/hero-companions';
import { HeroFacts } from '../../shared/hero/hero-facts';
import { HeroFeatures } from '../../shared/hero/hero-features';
import { HeroForm } from '../../shared/hero/hero-form';
import { HeroResources } from '../../shared/hero/hero-resources';
import { HeroSpells } from '../../shared/hero/hero-spells';
import { HeroStates } from '../../shared/hero/hero-states';
import { HeroThings } from '../../shared/hero/hero-things';
import { Inspiration } from '../../shared/hero/inspiration';
import { NumberCard } from '../../shared/hero/number-card';
import { Resting } from '../../shared/hero/resting';
import { SpellCard } from '../../shared/hero/spell-card';
import { Touching } from '../../shared/hero/touching';
import { Trying } from '../../shared/hero/trying';
import { EmblemChooser } from '../../shared/medal/emblem-chooser';
import { PageTies } from '../../shared/ties/page-ties';
import { LevelUp } from './level-up';
import { OwnTraits } from './own-traits';

/** The sheet of a character: everything on one page, as the ones of paper. Touching a number rolls it. */
@Component({
  selector: 'app-hero-page',
  imports: [
    ...[Confirmation, Decision, Dialog, EmblemChooser, Icon, LevelUp, Line, NumberCard, Portrait],
    ...[HeroAbilities, HeroAttacks, HeroFacts, HeroFeatures, HeroResources, HeroSpells],
    ...[HeroCompanions, HeroForm, HeroStates, HeroThings, Inspiration, OwnTraits],
    ...[PageTies, Resting, SpellCard],
  ],
  templateUrl: './hero-page.html',
  styleUrl: './hero-page.scss',
  providers: [Touching],
})
export class HeroPage {
  /** From the address. */
  readonly hero = input.required<string>();

  protected readonly story = inject(Story);
  protected readonly heroes = inject(Heroes);
  protected readonly touching = inject(Touching);
  private readonly characters = inject(Characters);
  private readonly trying = inject(Trying);
  private readonly router = inject(Router);
  private readonly numbers = viewChild.required<Dialog>('numbers');
  private readonly spells = viewChild.required<Dialog>('spells');
  private readonly levels = viewChild.required<Dialog>('levels');

  protected readonly classesOf = classesOf;
  protected readonly lines = BIOGRAPHY;
  protected readonly it = computed(() => this.heroes.whole(this.hero()));
  /** Of the others, only what their companions can know. */
  protected readonly seen = computed(() => this.heroes.of(this.hero()));
  protected readonly creature = computed(() => this.characters.of(this.hero()));
  protected readonly emblem = computed(() => this.creature()?.emblem ?? NO_EMBLEM);
  protected readonly spell = signal<KnownSpellView | undefined>(undefined);

  protected readonly line = computed(() => lineOf(this.it()?.whole.numbers.classes ?? []));
  protected readonly origin = computed(() => {
    const { species, background } = this.it()?.whole.numbers ?? {};
    const alignment = this.it()?.whole.build.biography['ALIGNMENT'];
    return [[species, background?.toLowerCase()].filter(Boolean).join(', '), alignment]
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly canGoUp = computed(() => {
    const whole = this.it()?.whole;
    return !!whole && whole.granted > whole.build.levels.length;
  });
  /** What the rules leave to them and they have not decided yet. */
  protected readonly decisions = computed(() =>
    byWeight(this.it()?.whole.numbers.decisions ?? []).filter(
      ({ amount, picked }) => amount || picked.length,
    ),
  );
  protected readonly pending = computed(() =>
    this.decisions().filter(({ amount, picked }) => picked.length < amount),
  );
  /** While somebody is choosing, what is already decided does not go away from under their finger. */
  protected readonly choosing = signal<ReadonlySet<string> | undefined>(undefined);
  protected readonly asked = computed(() =>
    this.decisions().filter(({ path }) => !!this.choosing()?.has(path) || this.isNew(path)),
  );
  private readonly known = signal<ReadonlySet<string>>(new Set());

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(`${this.creature()?.name ?? 'Un personaje'} · Taverna`));
    effect(() => {
      if (this.touching.touched()) {
        this.numbers().open();
      }
    });
  }

  /** Something that has just been chosen can ask for something else. */
  private isNew(path: string): boolean {
    return !!this.choosing() && !this.known().has(path);
  }

  protected choose(some: readonly { path: string }[], dialog: Dialog): void {
    this.known.set(new Set(this.decisions().map(({ path }) => path)));
    this.choosing.set(new Set(some.map(({ path }) => path)));
    dialog.open();
  }

  protected pick(path: string, values: string[]): void {
    void this.trying.to(
      this.heroes.build(this.hero(), ({ picks }) => ({ picks: { ...picks, [path]: values } })),
    );
  }

  protected read(spell: KnownSpellView): void {
    this.spell.set(spell);
    this.spells().open();
  }

  protected goUp(): void {
    this.levels().open();
  }

  protected readonly rename = (name: string): void => {
    void this.trying.to(this.heroes.write(this.hero(), () => ({ name })));
  };

  protected draw(emblem: EmblemView): void {
    void this.trying.to(this.heroes.write(this.hero(), () => ({ emblem })));
  }

  protected readonly portray = (_name: string, image: Blob): Promise<void> =>
    this.heroes.putPortrait(this.hero(), image);

  protected faceless(): void {
    void this.trying.to(this.heroes.takePortraitAway(this.hero()));
  }

  protected give(owner: string): void {
    void this.trying.to(this.heroes.write(this.hero(), () => ({ owner: owner || undefined })));
  }

  protected tell(line: string): (text: string) => void {
    return (text) =>
      void this.trying.to(
        this.heroes.build(this.hero(), ({ biography }) => {
          const others = Object.entries(biography).filter(([each]) => each !== line);
          return { biography: Object.fromEntries(text ? [...others, [line, text]] : others) };
        }),
      );
  }

  protected readonly delete = async (): Promise<void> => {
    await this.heroes.delete(this.hero());
    await this.router.navigate(['/campanas', this.story.campaign]);
  };
}
