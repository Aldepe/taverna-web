import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  resource,
  signal,
} from '@angular/core';
import { DecisionView, EntryRowView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { levelOf, SCHOOLS } from '../../../core/catalogue/words';
import { EntrySheet } from '../../catalogue/entry-sheet';
import { Icon } from '../../codex/icon';
import { toggled } from './chips';

const byName = (one: EntryRowView, other: EntryRowView) =>
  (one.spell?.level ?? 0) - (other.spell?.level ?? 0) || one.name.localeCompare(other.name, 'es');

/** The spells of a list, to choose some. On one side their names, and on the other one the text of the last touched. */
@Component({
  selector: 'app-spell-picker',
  imports: [EntrySheet, Icon],
  template: `
    <p class="look">
      <input
        #box
        class="plain"
        type="search"
        placeholder="Buscar un conjuro"
        aria-label="Buscar un conjuro"
        (input)="words.set(box.value.trim())"
      />
      @if (lists().length) {
        <label class="check">
          <input #any type="checkbox" [checked]="anyList()" (change)="anyList.set(any.checked)" />
          De cualquier clase
        </label>
      }
    </p>
    <div class="both">
      <div class="list" tabindex="-1">
        @if (suggested().length && !words()) {
          <h4>Para empezar</h4>
          <ul>
            @for (row of suggested(); track row.id) {
              <li [class.picked]="isPicked(row)">
                <button type="button" [attr.aria-pressed]="isPicked(row)" (click)="pick(row)">
                  <app-icon [name]="isPicked(row) ? 'check' : 'nearer'" />
                  <strong>{{ row.name }}</strong> <small>{{ detail(row) }}</small>
                </button>
              </li>
            }
          </ul>
        }
        @for (group of groups(); track group.level) {
          <h4>{{ levelOf(group.level) }}</h4>
          <ul>
            @for (row of group.rows; track row.id) {
              <li [class.picked]="isPicked(row)">
                <button type="button" [attr.aria-pressed]="isPicked(row)" (click)="pick(row)">
                  <app-icon [name]="isPicked(row) ? 'check' : 'nearer'" />
                  <strong>{{ row.name }}</strong> <small>{{ detail(row) }}</small>
                </button>
              </li>
            }
          </ul>
        } @empty {
          <p class="none">{{ rows.isLoading() ? 'Buscando…' : 'No hay ninguno así.' }}</p>
        }
      </div>
      <aside>
        @if (reading(); as entry) {
          <app-entry-sheet [entry]="entry" />
        } @else {
          <p class="none">Toca uno para leerlo. Con otro toque, lo dejas.</p>
        }
      </aside>
    </div>
  `,
  styles: `
    @use '../hero' as *;

    :host {
      display: grid;
      gap: 0.6rem;
    }

    .look {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 1.2rem;

      .plain {
        flex: 0 1 17rem;
        min-width: 0;
      }
    }

    .both {
      display: grid;
      grid-template-columns: minmax(15rem, 1fr) minmax(0, 1.25fr);
      gap: 1.2rem;
      height: var(--cards, 30rem);
    }

    .list,
    aside {
      overflow: auto;
      scrollbar-width: thin;
    }

    aside {
      padding: 0.7rem 1rem;
      border: 1.5px solid var(--line);
      background: var(--field);
    }

    h4 {
      position: sticky;
      z-index: 1;
      top: 0;
      margin: 0;
      padding: 0.1rem 0.4rem;
      color: var(--red);
      background: var(--page);
      font: 750 1.05rem/1.4 var(--title-font);
    }

    ul {
      @include rows;

      margin-bottom: 0.6rem;
    }

    li {
      @include line;
    }

    .picked {
      background: color-mix(in srgb, var(--gold) 34%, transparent);
    }

    button {
      @include bare;

      gap: 0.5rem;
      width: 100%;
      min-height: 2.2rem;
      line-height: 1.1;

      app-icon {
        flex: none;
        width: 1.1rem;
        color: var(--soft);
      }
    }

    .picked app-icon {
      color: var(--green);
    }

    strong {
      flex: 1;
      font-weight: 650;
    }

    small {
      color: var(--soft);
      font-size: 0.95rem;
    }

    .none {
      color: var(--soft);
    }

    @media (max-width: 47rem) {
      .both {
        grid-template-columns: minmax(0, 1fr);
        height: auto;
      }

      .list {
        max-height: 22rem;
      }
    }
  `,
})
export class SpellPicker {
  readonly decision = input.required<DecisionView>();
  readonly changed = output<string[]>();

  private readonly catalogue = inject(Catalogue);
  protected readonly levelOf = levelOf;
  protected readonly words = signal('');
  protected readonly anyList = signal(false);
  private readonly touched = signal<string | undefined>(undefined);

  protected readonly lists = computed(() => this.decision().spells?.lists ?? []);
  private readonly question = computed(
    () => {
      const { from = 0, to = 9, ritual = false } = this.decision().spells ?? {};
      return { from, to, ritual, lists: this.anyList() ? [] : this.lists() };
    },
    { equal: (one, other) => JSON.stringify(one) === JSON.stringify(other) },
  );
  /** All the ones that can be chosen. Looking for one of them does not need the server again. */
  protected readonly rows = resource({
    params: () => this.question(),
    loader: async ({ params: { from, to, ritual, lists } }) => {
      const some = await Promise.all(
        (lists.length ? lists : [undefined]).map((forClass) =>
          this.catalogue.look({ kinds: ['SPELL'], from, to, forClass }),
        ),
      );
      const all = new Map(some.flat().map((row) => [row.id, row]));
      return [...all.values()].filter(({ spell }) => !ritual || spell?.ritual).sort(byName);
    },
  });
  private readonly all = computed(() => (this.rows.hasValue() ? this.rows.value() : []));

  protected readonly groups = computed(() => {
    const words = this.words().toLocaleLowerCase('es');
    const groups = new Map<number, EntryRowView[]>();
    this.all()
      .filter(({ name, english }) => `${name} ${english}`.toLocaleLowerCase('es').includes(words))
      .forEach((row) => {
        const level = row.spell?.level ?? 0;
        groups.set(level, [...(groups.get(level) ?? []), row]);
      });
    return [...groups].map(([level, rows]) => ({ level, rows }));
  });
  /** The ones that the document recommends to the ones who do not know what to take. */
  protected readonly suggested = computed(() => {
    const entry = this.catalogue.entry(this.decision().entry ?? '');
    const some = (entry?.heroClass ?? entry?.subclass)?.casting?.suggested ?? [];
    return this.all().filter(({ id }) => some.includes(id));
  });
  protected readonly reading = computed(() =>
    this.catalogue.entry(this.touched() ?? this.decision().picked.at(-1) ?? ''),
  );

  constructor() {
    effect(() => this.catalogue.bring(this.touched() ?? this.decision().picked.at(-1)));
  }

  protected isPicked({ id }: EntryRowView): boolean {
    return this.decision().picked.includes(id);
  }

  protected detail({ spell }: EntryRowView): string {
    return [
      spell && SCHOOLS[spell.school].toLowerCase(),
      spell?.concentration && 'C',
      spell?.ritual && 'R',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected pick({ id }: EntryRowView): void {
    const { picked, amount } = this.decision();
    this.touched.set(id);
    this.changed.emit(toggled(picked, id, amount));
  }
}
