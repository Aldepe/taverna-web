import { Component, computed, effect, inject, output, signal } from '@angular/core';
import { EntryRowView, EntryView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { ALL_SHELVES, SHELVES } from '../../../core/catalogue/shelves';
import { SQUARES } from '../../../core/catalogue/words';
import { explain } from '../../../core/problems/problems';
import { Carried } from '../../../shared/carry/carried';
import { Spot } from '../../../shared/carry/carrying';
import { EntrySheet } from '../../../shared/catalogue/entry-sheet';
import { Finder } from '../../../shared/catalogue/finder';
import { ShowEntry } from '../../../shared/catalogue/show-entry';
import { Icon } from '../../../shared/codex/icon';
import { Table } from '../table';
import { LookingUp } from './looking-up';

/** A monster that is going to the map, how many squares it takes up, and where it has been let go. */
export interface Wanted {
  monster: string;
  size: number;
  at?: Spot;
}

/** The rules at hand, without leaving the map. For the DM, also the bestiary. */
@Component({
  selector: 'app-look-up',
  imports: [Carried, EntrySheet, Finder, Icon, ShowEntry],
  template: `
    @if (looking.entry()) {
      <section class="read" aria-label="Lo que consultas" tabindex="0">
        <button type="button" class="quiet" (click)="looking.back()">
          <app-icon name="previous" /> Volver
        </button>
        @for (it of found(); track it.id) {
          <article>
            <app-entry-sheet [entry]="it" />
            @if (table.dm()) {
              <footer>
                @if (it.monster) {
                  <button type="button" (click)="put(it)">Poner en el mapa</button>
                }
                <app-show-entry [entry]="it" (shown)="tell(it.name, $event)" />
              </footer>
            }
          </article>
        }
      </section>
    }
    <!-- It stays behind, with what was being looked for. -->
    <div class="find" [hidden]="!!looking.entry()">
      <div class="shelves" role="group" aria-label="Dónde buscar">
        @for (shelf of shelves(); track shelf) {
          <button
            type="button"
            [attr.aria-label]="about[shelf].name"
            [title]="about[shelf].name"
            [attr.aria-pressed]="shelf === looking.shelf()"
            [style.--c]="about[shelf].colour"
            (click)="looking.shelf.set(shelf)"
          >
            <app-icon [name]="about[shelf].icon" />
          </button>
        }
        <b>{{ about[looking.shelf()].name }}</b>
      </div>
      <app-finder
        [shelf]="looking.shelf()"
        [loose]="looking.shelf() === 'MONSTERS'"
        (picked)="looking.open($event.id)"
        (letGo)="leave($event.row, $event.at)"
      />
    </div>
    <app-carried />
    <p class="spoken" role="status">{{ said() }}</p>
  `,
  styles: `
    :host {
      display: grid;
      grid-template: minmax(0, 1fr) / minmax(0, 1fr);
      min-height: 0;
    }

    .read,
    .find {
      grid-area: 1 / 1;
      min-height: 0;
    }

    .read {
      padding: 0.3rem 1.1rem 1.5rem;
      overflow: auto;
      scrollbar-color: var(--gold) transparent;
      scrollbar-width: thin;

      &:focus-visible {
        outline-offset: -3px;
      }

      > .quiet {
        gap: 0.3rem;
        font-size: 1.1rem;

        app-icon {
          width: 1.2rem;
        }
      }
    }

    article {
      animation: leaf 0.45s cubic-bezier(0.3, 0.9, 0.3, 1);
    }

    footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem 1rem;
      margin-top: 1.2rem;

      > button {
        min-height: 2.6rem;
        padding: 0 1rem;
        font-size: 1.1rem;
      }
    }

    .find {
      display: grid;
      grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
      gap: 0.7rem;
      padding: 0.8rem 0.6rem 0 1.1rem;

      &[hidden] {
        display: none;
      }
    }

    .shelves {
      display: flex;
      align-items: center;
      gap: 0.5rem;

      button {
        width: 2.5rem;
        min-height: 2.5rem;
        padding: 0.35rem;
        border-width: 2px;
        background: var(--c);

        &[aria-pressed='false'] {
          opacity: 0.6;
        }

        &[aria-pressed='true'] {
          box-shadow: 0 0 0 4px var(--red);
        }
      }

      app-icon {
        width: 100%;
      }

      b {
        margin-left: 0.3rem;
        font: 750 1.3rem/1.1 var(--title-font);
      }
    }

    @keyframes leaf {
      from {
        opacity: 0;
        transform: translateX(-1rem);
      }
    }
  `,
})
export class LookUp {
  protected readonly table = inject(Table);
  protected readonly looking = inject(LookingUp);
  private readonly catalogue = inject(Catalogue);
  readonly wanted = output<Wanted>();

  protected readonly about = SHELVES;
  protected readonly shelves = computed(() =>
    ALL_SHELVES.filter((shelf) => shelf !== 'MONSTERS' || this.table.dm()),
  );
  protected readonly found = computed(() =>
    [this.catalogue.entry(this.looking.entry() ?? '') ?? []].flat(),
  );
  protected readonly said = signal('');

  constructor() {
    effect(() => this.catalogue.bring(this.looking.entry()));
  }

  protected put({ id, monster }: EntryView): void {
    this.wanted.emit({ monster: id, size: SQUARES[monster!.sizes[0]] });
  }

  protected leave({ id, monster }: EntryRowView, at: Spot): void {
    this.wanted.emit({ monster: id, size: SQUARES[monster!.sizes[0]], at });
  }

  protected async tell(name: string, showing: Promise<void>): Promise<void> {
    try {
      await showing;
      this.table.say(`Ya ven «${name}».`);
    } catch (problem) {
      this.table.say(explain(problem));
    }
  }
}
