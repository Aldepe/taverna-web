import { Component, inject, input, output, resource, signal } from '@angular/core';
import { BeastView } from '../../core/api/models';
import { Heroes } from '../../core/heroes/heroes';
import { Portrait } from '../codex/portrait';

/** The animals of the books, to turn into one of them or to bring one along. */
@Component({
  selector: 'app-beast-list',
  imports: [Portrait],
  template: `
    <input
      #box
      class="plain"
      type="search"
      placeholder="Buscar un animal"
      aria-label="Buscar un animal"
      (input)="words.set(box.value.trim())"
    />
    <ul>
      @for (it of beasts.value() ?? []; track it.id) {
        <li>
          <button
            type="button"
            [attr.aria-pressed]="isToChoose() ? picked().includes(it.id) : null"
            (click)="chosen.emit(it)"
          >
            <app-portrait [of]="it" />
            <span>
              <strong>{{ it.name }}</strong>
              <small
                >Desafío {{ it.challenge }} · CA {{ it.armorClass }} · {{ it.hitPoints }} PG ·
                {{ it.speed }}</small
              >
            </span>
          </button>
        </li>
      } @empty {
        <li class="none">{{ beasts.isLoading() ? 'Buscando…' : 'No hay ninguno así.' }}</li>
      }
    </ul>
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: grid;
      gap: 0.6rem;
    }

    .plain {
      max-width: 20rem;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
      gap: 0.4rem;
      max-height: var(--cards, 26rem);
      margin: 0;
      padding: 3px;
      overflow: auto;
      list-style: none;
      scrollbar-width: thin;
    }

    button {
      @include bare;

      gap: 0.7rem;
      width: 100%;
      min-height: 3.2rem;
      padding: 0.3rem 0.6rem;
      border: 1.5px solid var(--line);
      line-height: 1.15;

      &[aria-pressed='true'] {
        background: color-mix(in srgb, var(--gold) 34%, var(--field));
        box-shadow: 0 0 0 2px #e3b448;
      }

      app-portrait {
        flex: none;
        width: 2.5rem;
        border-width: 2px;
      }
    }

    strong {
      font-weight: 700;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 0.95rem;
    }

    .none {
      color: var(--soft);
    }
  `,
})
export class BeastList {
  /** The highest challenge. */
  readonly upTo = input(1);
  /** Whether some of them can be marked, and which ones are. */
  readonly isToChoose = input(false);
  readonly picked = input<readonly string[]>([]);
  readonly chosen = output<BeastView>();

  private readonly heroes = inject(Heroes);
  protected readonly words = signal('');
  protected readonly beasts = resource({
    params: () => ({ words: this.words(), upTo: this.upTo() }),
    loader: ({ params: { words, upTo } }) => this.heroes.beasts(words, upTo),
  });
}
