import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  resource,
} from '@angular/core';
import { EntryKind, EntryRowView } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { ABILITY_NAMES, listed, metres, SKILL_NAMES, TRAINING } from '../../core/heroes/words';
import { explain } from '../../core/problems/problems';
import { OptionSheet } from '../../shared/catalogue/option-sheet';
import { Portrait } from '../../shared/codex/portrait';
import { Dialog } from '../../shared/dialog/dialog';
import { Making, Part } from './making';

const ABOUT: Record<Part, { kind: EntryKind; question: string; choose: string }> = {
  class: { kind: 'CLASS', question: '¿Qué clase de aventurero es?', choose: 'Elegir' },
  species: { kind: 'SPECIES', question: '¿De qué pueblo viene?', choose: 'Es' },
  background: { kind: 'BACKGROUND', question: '¿Qué hacía antes de esto?', choose: 'Era' },
};

/** One of the three big questions: some medals, and what is known about the one that has been touched. */
@Component({
  selector: 'app-medal-step',
  imports: [Dialog, OptionSheet, Portrait],
  template: `
    <h1>{{ about().question }}</h1>
    <div class="both">
      <ul>
        @for (row of rows.value() ?? []; track row.id) {
          <li class="written" [style.--order]="$index">
            <button
              type="button"
              [attr.aria-pressed]="row.id === looked()"
              [class.chosen]="row.id === chosen()"
              (click)="looked.set(row.id)"
              (dblclick)="choose()"
            >
              <app-portrait [of]="{ name: row.name, emblem: emblemOf(row) }" />
              <span>{{ row.name }}</span>
              @if (row.inEnglish || row.ruleset === '2014' || row.own) {
                <small>{{ row.inEnglish ? 'en inglés' : row.own ? 'tuya' : 'de 2014' }}</small>
              }
            </button>
          </li>
        }
      </ul>
      @if (rows.error(); as problem) {
        <p role="alert">{{ explain(problem) }}</p>
      }
      @for (it of [entry()]; track it?.id) {
        @if (it) {
          <section class="deed" aria-live="polite">
            <header>
              <app-portrait [of]="{ name: it.name, emblem: emblemOf(it) }" />
              <div>
                <h2>{{ it.name }}</h2>
                <p>{{ summary() }}</p>
              </div>
            </header>
            <dl>
              @for (line of lines(); track line[0]) {
                <div>
                  <dt>{{ line[0] }}</dt>
                  <dd>{{ line[1] }}</dd>
                </div>
              }
            </dl>
            @if (features().length) {
              <h3>{{ part() === 'class' ? 'En el nivel 1' : 'Tiene' }}</h3>
              <p class="tags">
                @for (name of features(); track $index) {
                  <span>{{ name }}</span>
                }
              </p>
            }
            <button type="button" class="quiet" (click)="whole.open()">Leerlo entero</button>
            <button type="button" (click)="choose()">
              {{ about().choose }} {{ it.name.toLowerCase() }}
            </button>
          </section>
        } @else {
          <p class="hint">Toca uno para ver cómo es.</p>
        }
      }
    </div>
    <app-dialog #whole [title]="entry()?.name ?? ''">
      <ng-template>
        <app-option-sheet [entry]="entry()!" [titled]="false" />
      </ng-template>
    </app-dialog>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }

    h1 {
      font-size: clamp(1.7rem, 3vw, 2.2rem);
    }

    .both {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(16rem, 20.5rem);
      align-items: start;
      gap: 1.5rem;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(5.9rem, 1fr));
      gap: 1rem 0.6rem;
      margin: 0;
      padding: 0.3rem;
      list-style: none;
    }

    li button {
      display: grid;
      justify-items: center;
      gap: 0.35rem;
      width: 100%;
      min-height: 0;
      padding: 0.2rem;
      overflow: visible;
      border: 0;
      border-radius: 6px;
      outline: 0;
      color: var(--ink);
      background: none;
      font-size: 1.08rem;
      font-weight: 650;
      line-height: 1.1;
      text-shadow: none;

      &::after {
        display: none;
      }

      app-portrait {
        width: 4.6rem;
        transition:
          transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1),
          box-shadow 0.2s;
      }

      &:hover app-portrait {
        transform: scale(1.08) rotate(-4deg);
      }

      &[aria-pressed='true'] {
        color: var(--red);

        app-portrait {
          box-shadow:
            0 0 0 1.5px var(--outline),
            0 0 0 6px var(--red);
          transform: scale(1.05);
        }
      }

      &.chosen span::after {
        content: ' ✓';
        color: var(--green);
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
      }

      small {
        color: var(--soft);
        font-size: 0.9rem;
        font-weight: 500;
      }
    }

    section {
      position: sticky;
      top: 1rem;
      display: grid;
      gap: 0.7rem;
      font-size: 1.08rem;
      line-height: 1.28;
      animation: arrive 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    header {
      display: flex;
      align-items: center;
      gap: 0.9rem;

      app-portrait {
        flex: none;
        width: 4rem;
      }

      h2 {
        color: var(--title);
      }

      p {
        color: var(--soft);
        font-style: italic;
      }
    }

    dl {
      display: grid;
      gap: 0.15rem;
      margin: 0;
    }

    dt,
    dd {
      display: inline;
      margin: 0;
    }

    dt {
      margin-right: 0.35em;
      font-weight: 700;
    }

    h3 {
      color: var(--red);
      font-size: 1.15rem;
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;

      span {
        padding: 0 0.6rem;
        border: 1.5px solid color-mix(in srgb, var(--gold) 75%, transparent);
        border-radius: 99px;
        font-size: 1rem;
      }
    }

    .quiet {
      justify-self: start;
      min-height: 1.9rem;
      font-size: 1.05rem;
    }

    .hint {
      color: var(--soft);
    }

    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateX(1.2rem);
      }
    }

    @media (max-width: 60rem) {
      .both {
        grid-template-columns: minmax(0, 1fr);
      }

      section {
        position: static;
      }
    }
  `,
})
export class MedalStep {
  readonly part = input.required<Part>();
  readonly done = output();

  private readonly catalogue = inject(Catalogue);
  private readonly making = inject(Making);
  protected readonly emblemOf = emblemOf;
  protected readonly explain = explain;
  protected readonly about = computed(() => ABOUT[this.part()]);
  protected readonly chosen = computed(() => this.making.chosen(this.part()));
  /** The one that is being read, which may not be the one that they are going to choose. */
  protected readonly looked = linkedSignal(() => this.chosen());
  protected readonly entry = computed(() => this.catalogue.entry(this.looked() ?? ''));

  protected readonly rows = resource({
    params: () => ({ kind: this.about().kind, edition: this.catalogue.edition() }),
    loader: async ({ params: { kind } }) => inOrder(await this.catalogue.look({ kinds: [kind] })),
  });

  protected readonly summary = computed(() => {
    const { heroClass, species, background } = this.entry() ?? {};
    if (heroClass) {
      const { likes, complexity } = heroClass;
      return `${likes}. Dificultad ${complexity.toLowerCase()}.`;
    }
    return species ? species.size : background ? 'Trasfondo' : '';
  });
  protected readonly features = computed(() => {
    const { heroClass, species, background } = this.entry() ?? {};
    return ((heroClass ?? species ?? background)?.features ?? [])
      .filter(({ level, key }) => level === 1 && key !== 'details')
      .map(({ name }) => name);
  });
  protected readonly lines = computed<(readonly [string, string])[]>(() => {
    const { heroClass, species, background } = this.entry() ?? {};
    const names = (some: readonly (keyof typeof ABILITY_NAMES)[]) =>
      listed(some.map((each) => ABILITY_NAMES[each].name));
    if (heroClass) {
      const { primary, die, saves, armor, casting } = heroClass;
      return [
        ['Característica principal', names(primary)],
        ['Dado de golpe', `1d${die} por nivel`],
        ['Salvaciones', names(saves)],
        [
          'Armaduras',
          armor.length ? listed(armor.map((each) => TRAINING[each] ?? each)) : 'ninguna',
        ],
        ['Magia', casting ? magicOf(casting.cantrips?.[0], casting.prepared?.[0]) : 'no'],
      ];
    }
    if (species) {
      return [['Velocidad', metres(species.speed)]];
    }
    if (background) {
      const { abilities, skills, tools } = background;
      return (
        [
          ['Puede aumentar', abilities.length ? names(abilities) : 'la que quieras'],
          ['Habilidades', listed(skills.map((each) => SKILL_NAMES[each]))],
          ['Dote', this.catalogue.entry(background.feat ?? '')?.name ?? 'una de origen'],
          ['Herramientas', tools],
        ] as const
      ).filter(([, text]) => text);
    }
    return [];
  });

  constructor() {
    effect(() => {
      this.catalogue.bring(this.looked());
      this.catalogue.bring(this.entry()?.background?.feat);
    });
  }

  protected choose(): void {
    const id = this.looked();
    if (id) {
      void this.making.choose(this.part(), { id });
      this.done.emit();
    }
  }
}

const magicOf = (cantrips = 0, prepared = 0) =>
  [cantrips && `${cantrips} trucos`, prepared && `${prepared} conjuros`]
    .filter(Boolean)
    .join(' y ') || 'más adelante';

/** The ones of the document first, and the ones of other books after them. */
const inOrder = (rows: EntryRowView[]): EntryRowView[] =>
  [...rows].sort(
    (one, other) =>
      Number(one.inEnglish) - Number(other.inEnglish) || one.name.localeCompare(other.name, 'es'),
  );
