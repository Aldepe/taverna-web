import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
} from '@angular/core';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { signed } from '../../core/catalogue/words';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { Rolls } from '../../core/dice/rolls';
import { RulesText } from '../../shared/catalogue/rules-text';
import { Portrait } from '../../shared/codex/portrait';
import { Figure } from '../../shared/forms/figure';
import { Trying } from '../../shared/hero/trying';
import { filter, firstValueFrom } from 'rxjs';

/** One level more: in which class, and how many points it gives. What there is to choose comes after that. */
@Component({
  selector: 'app-level-up',
  imports: [Figure, Portrait, RulesText],
  template: `
    <div class="classes" role="group" aria-label="En qué clase">
      @for (it of classes(); track it.id) {
        <button type="button" [attr.aria-pressed]="it.id === chosen()" (click)="chosen.set(it.id)">
          <app-portrait [of]="{ name: it.name, emblem: it.emblem }" />
          <span>
            <strong>{{ it.name }} {{ it.level + 1 }}</strong>
            <small>{{ it.level ? 'sigue con lo suyo' : 'una clase nueva' }}</small>
          </span>
        </button>
      }
      @if (!others()) {
        <button type="button" class="more" (click)="others.set(true)">Otra clase</button>
      }
    </div>

    @if (entry()?.heroClass; as it) {
      <section>
        <h3>Puntos de golpe</h3>
        <p class="points" role="group" aria-label="Puntos de golpe del nivel">
          <button type="button" [attr.aria-pressed]="!die()" (click)="die.set(undefined)">
            La media, {{ average(it.die) }}
          </button>
          <button
            type="button"
            [attr.aria-pressed]="!!die()"
            [disabled]="busy()"
            (click)="roll(it.die)"
          >
            {{ die() ? 'Ha salido un ' + die() : 'Tirar 1d' + it.die }}
          </button>
          <span class="other">
            o el que tengas
            <app-figure
              label="Lo que ha salido"
              hint="–"
              [value]="die()"
              [least]="1"
              [most]="it.die"
              (changed)="die.set($event)"
            />
          </span>
          <span>y {{ signed(constitution()) }} de Constitución</span>
        </p>
      </section>
      @if (features().length) {
        <section>
          <h3>Lo que gana</h3>
          @for (feature of features(); track feature.key) {
            <app-rules-text [lead]="feature.name" [text]="feature.text" />
          }
        </section>
      }
    }
    <p>
      <button type="button" [disabled]="!chosen() || busy()" (click)="goUp()">
        Subir de nivel
      </button>
    </p>
  `,
  styles: `
    @use '../../shared/hero/hero' as *;

    :host {
      display: grid;
      gap: 1.1rem;
    }

    .classes {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
      gap: 0.5rem;
      max-height: 19rem;
      padding: 3px;
      overflow: auto;
      scrollbar-width: thin;

      button {
        @include bare;

        gap: 0.8rem;
        min-height: 3.6rem;
        padding: 0.3rem 0.8rem;
        border: 1.5px solid var(--line);
        line-height: 1.15;

        &[aria-pressed='true'],
        &[aria-pressed='true']:hover {
          background: color-mix(in srgb, var(--gold) 34%, var(--field));
          box-shadow: 0 0 0 3px #e3b448;
        }
      }

      .more {
        justify-content: center;
        border-style: dashed;
        color: var(--blue);
        font-weight: 700;
      }

      app-portrait {
        flex: none;
        width: 2.8rem;
      }

      strong,
      small {
        display: block;
      }

      small {
        color: var(--soft);
        font-size: 0.97rem;
      }
    }

    section {
      display: grid;
      gap: 0.6rem;
      max-height: 21rem;
      overflow: auto;
      font-size: 1.12rem;
      line-height: 1.3;
      scrollbar-width: thin;
    }

    h3 {
      color: var(--red);
      font-size: 1.3rem;
    }

    .points {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.8rem;

      button {
        @include bare;

        min-height: 2.4rem;
        padding: 0 1rem;
        border: 1.5px solid var(--line);
        border-radius: 99px;
        font-weight: 600;

        &[aria-pressed='true'],
        &[aria-pressed='true']:hover {
          color: #1f1a14;
          background: #e3b448;
        }
      }

      span:not(.other) {
        color: var(--soft);
      }
    }
  `,
})
export class LevelUp {
  readonly hero = input.required<OwnHero>();
  readonly done = output();

  private readonly heroes = inject(Heroes);
  private readonly catalogue = inject(Catalogue);
  private readonly rolls = inject(Rolls);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  /** Whether they are looking at the classes that they do not have. */
  protected readonly others = signal(false);
  protected readonly busy = signal(false);
  protected readonly die = signal<number | undefined>(undefined);

  private readonly rows = resource({
    loader: () => this.catalogue.look({ kinds: ['CLASS'] }),
  });
  protected readonly classes = computed(() => {
    const mine = new Map(this.hero().whole.numbers.classes.map((it) => [it.class, it.level]));
    return (this.rows.hasValue() ? this.rows.value() : [])
      .map((row) => ({
        ...{ id: row.id, name: row.name, emblem: emblemOf(row), level: mine.get(row.id) ?? 0 },
      }))
      .filter(({ level }) => level || this.others())
      .sort((one, other) => other.level - one.level || one.name.localeCompare(other.name, 'es'));
  });
  /** Unless somebody says something else, they go on with the last one. */
  protected readonly chosen = linkedSignal(() => this.hero().whole.build.levels.at(-1)?.class);
  protected readonly entry = computed(() => this.catalogue.entry(this.chosen() ?? ''));
  protected readonly constitution = computed(
    () =>
      this.hero().whole.numbers.abilities.find(({ ability }) => ability === 'CONSTITUTION')
        ?.modifier ?? 0,
  );
  protected readonly features = computed(() => {
    const next =
      1 + this.hero().whole.build.levels.filter((each) => each.class === this.chosen()).length;
    const isNew = ({ level }: { level: number }) => level === next;
    const mine = this.hero().whole.numbers.features.find(({ kind }) => kind === 'SUBCLASS');
    const subclass = this.catalogue.entry(mine?.entry ?? '')?.subclass;
    return [
      ...(this.entry()?.heroClass?.features.filter(isNew) ?? []),
      ...(subclass?.class === this.chosen() ? (subclass?.features.filter(isNew) ?? []) : []),
    ];
  });

  constructor() {
    effect(() => this.catalogue.bring(this.chosen()));
  }

  protected readonly average = (die: number) => die / 2 + 1;

  protected async roll(sides: number): Promise<void> {
    this.busy.set(true);
    const label = 'Puntos de golpe del nivel';
    const answer = firstValueFrom(this.rolls.news.pipe(filter((roll) => roll.label === label)));
    if (await this.trying.to(this.rolls.loose(`1d${sides}`, { label }))) {
      this.die.set((await answer).total);
    }
    this.busy.set(false);
  }

  protected async goUp(): Promise<void> {
    this.busy.set(true);
    const level = { class: this.chosen()!, die: this.die() };
    const work = this.heroes.build(this.hero().id, ({ levels }) => ({
      levels: [...levels, level],
    }));
    if (await this.trying.to(work)) {
      this.done.emit();
    }
    this.busy.set(false);
  }
}
