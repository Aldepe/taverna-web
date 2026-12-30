import { Component, computed, DestroyRef, inject, resource, signal } from '@angular/core';
import { BookResponse, EntryKind, SourceTrouble } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { listed } from '../../../core/heroes/words';
import { Story } from '../../../core/story/story';
import { Icon } from '../../../shared/codex/icon';
import { Notice } from '../notice';

/** What each kind is called when there is one, and when there are several. */
const KINDS: Record<EntryKind, readonly [string, string]> = {
  MONSTER: ['monstruo', 'monstruos'],
  SPELL: ['conjuro', 'conjuros'],
  EQUIPMENT: ['cosa', 'cosas'],
  MAGIC_ITEM: ['objeto mágico', 'objetos mágicos'],
  RULE: ['regla', 'reglas'],
  CLASS: ['clase', 'clases'],
  SUBCLASS: ['subclase', 'subclases'],
  SPECIES: ['especie', 'especies'],
  BACKGROUND: ['trasfondo', 'trasfondos'],
  FEAT: ['dote', 'dotes'],
};

const LICENCES: Readonly<Record<string, { name: string; address: string }>> = {
  'CC-BY-4.0': {
    name: 'CC BY 4.0',
    address: 'https://creativecommons.org/licenses/by/4.0/deed.es',
  },
  'OGL-1.0a': {
    name: 'Open Game License 1.0a',
    address: 'https://opengamingfoundation.org/ogl.html',
  },
};

const TROUBLES: Record<SourceTrouble, string> = {
  UNREACHABLE: 'No contestó, o este servidor no tiene conexión.',
  REFUSED: 'Contestó que no.',
  NOT_UNDERSTOOD: 'Contestó algo que no se entiende.',
  INTERRUPTED: 'Se cerró la aplicación a medias.',
};

const NUMBER = new Intl.NumberFormat('es');
/** How often it looks while a book is on its way, in milliseconds. */
const AGAIN = 1_500;

/**
 * The books that anybody can publish. The DM says which ones they want, and only then they are brought to this server.
 * The players only see the ones that are being used.
 */
@Component({
  selector: 'app-open-books',
  imports: [Icon],
  template: `
    <ul>
      @for (it of books.value() ?? []; track it.id) {
        <li [class.chosen]="it.chosen">
          <div>
            <h3 lang="en">{{ it.title }}</h3>
            <p>{{ inside(it) }}</p>
            <p class="soft">
              <span lang="en">{{ it.publisher }}</span>.
              @for (licence of it.licences; track licence; let last = $last) {
                @if (licences[licence]; as about) {
                  <a [href]="about.address" target="_blank" rel="noopener">{{ about.name }}</a>{{
                    last ? '.' : ' y '
                  }}
                }
              }
              <a [href]="it.address" target="_blank" rel="noopener">Ver el libro</a>
            </p>
            @if (it.authors) {
              <details>
                <summary>Quién lo ha escrito</summary>
                <p lang="en">{{ it.authors }}</p>
              </details>
            }
          </div>
          @if (story.dm()) {
            <div class="state" [attr.aria-live]="it.chosen ? 'polite' : null">
              @if (!it.chosen) {
                <button type="button" class="small" [disabled]="busy()" (click)="choose(it)">
                  Añadirlo
                </button>
              } @else {
                @switch (it.state) {
                  @case ('RUNNING') {
                    <span>Trayéndolo, {{ number(it.here) }} de {{ number(total(it)) }}</span>
                    <progress
                      [value]="it.here"
                      [max]="total(it)"
                      [attr.aria-label]="'Cuánto ha llegado de ' + it.title"
                    ></progress>
                  }
                  @case ('FAILED') {
                    <span class="bad">{{ troubles[it.trouble ?? 'UNREACHABLE'] }}</span>
                    <button type="button" class="small" [disabled]="busy()" (click)="choose(it)">
                      Volver a intentarlo
                    </button>
                  }
                  @default {
                    <span class="good"><app-icon name="check" /> En tu catálogo</span>
                  }
                }
                <button
                  type="button"
                  class="quiet"
                  [attr.aria-label]="'Quitar ' + it.title"
                  [disabled]="busy()"
                  (click)="leave(it)"
                >
                  Quitarlo
                </button>
              }
            </div>
          }
        </li>
      } @empty {
        <li class="none">
          {{
            books.isLoading()
              ? 'Buscándolos…'
              : story.dm()
                ? 'Ahora no se puede ver la lista.'
                : 'Tu DM no usa ninguno.'
          }}
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    ul {
      display: grid;
      gap: 0.6rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1.5rem;
      padding: 0.6rem 1rem 0.7rem;
      border: 1.5px solid color-mix(in srgb, var(--line) 45%, transparent);
      background: color-mix(in srgb, var(--field) 60%, transparent);

      > div:first-child {
        flex: 1 1 20rem;
      }

      &.chosen {
        border-color: var(--gold);
        box-shadow: inset 0 0 0 2.5px var(--gold);
      }

      &.none {
        color: var(--soft);
      }
    }

    h3 {
      font-size: 1.25rem;
      line-height: 1.15;
    }

    p {
      line-height: 1.25;
      font-variant-numeric: lining-nums;
    }

    .soft,
    details {
      color: var(--soft);
      font-size: 1.05rem;
    }

    .state {
      display: grid;
      justify-items: end;
      gap: 0.2rem;
      max-width: 16rem;
      text-align: right;
      line-height: 1.2;
    }

    .good {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      color: var(--green);
      font-weight: 700;

      app-icon {
        width: 1.2rem;
      }
    }

    .bad {
      color: var(--red);
    }

    progress {
      width: 12rem;
      height: 0.8rem;
      overflow: hidden;
      border: 1.5px solid var(--outline);
      border-radius: 3px;
      appearance: none;
      background: #2b1718;

      &::-webkit-progress-bar {
        background: #2b1718;
      }

      &::-webkit-progress-value {
        background: linear-gradient(#eec25a, #b5790f);
        transition: width 0.5s;
      }

      &::-moz-progress-bar {
        background: linear-gradient(#eec25a, #b5790f);
      }
    }

    .quiet {
      min-height: 1.9rem;
      font-size: 1.05rem;
    }
  `,
})
export class OpenBooks {
  protected readonly story = inject(Story);
  private readonly catalogue = inject(Catalogue);
  private readonly notice = inject(Notice);

  protected readonly licences = LICENCES;
  protected readonly troubles = TROUBLES;
  protected readonly busy = signal(false);
  protected readonly books = resource({ loader: () => this.catalogue.books() });
  /** While one of them is coming, the page looks how it goes. */
  private readonly isComing = computed(() =>
    (this.books.value() ?? []).some(({ chosen, state }) => chosen && state === 'RUNNING'),
  );
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected readonly number = (many: number) => NUMBER.format(many);

  protected total({ contents }: BookResponse): number {
    return contents.reduce((sum, { count }) => sum + count, 0);
  }

  protected inside({ contents }: BookResponse): string {
    const all = contents.map(
      ({ kind, count }) => `${NUMBER.format(count)} ${KINDS[kind][count === 1 ? 0 : 1]}`,
    );
    const text = listed(all);
    return text.charAt(0).toUpperCase() + text.slice(1) + '.';
  }

  protected async choose({ id }: BookResponse): Promise<void> {
    await this.change(this.catalogue.choose(id));
  }

  protected async leave({ id }: BookResponse): Promise<void> {
    await this.change(this.catalogue.leave(id));
  }

  private async change(work: Promise<void>): Promise<void> {
    this.busy.set(true);
    if (await this.notice.try(work)) {
      await this.look();
    }
    this.busy.set(false);
  }

  /** It goes on by itself in the server, so the page looks until all of them have arrived. */
  private async look(): Promise<void> {
    clearTimeout(this.timer);
    const wasComing = this.isComing();
    try {
      this.books.set(await this.catalogue.books());
    } catch {
      // The next time that it looks, it may answer.
    }
    if (this.isComing()) {
      this.timer = setTimeout(() => void this.look(), AGAIN);
    } else if (wasComing) {
      this.catalogue.hasMore();
    }
  }
}
