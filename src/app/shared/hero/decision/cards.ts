import { Component, computed, inject, input, output, signal } from '@angular/core';
import { EmblemView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { EntrySheet } from '../../catalogue/entry-sheet';
import { RulesText } from '../../catalogue/rules-text';
import { Icon } from '../../codex/icon';
import { Portrait } from '../../codex/portrait';
import { toggled } from './chips';

/** Something to choose that needs to be read first. Its text is here, or in an entry of the catalogue. */
export interface Card {
  key: string;
  name: string;
  detail?: string;
  text?: string;
  entry?: string;
  emblem?: EmblemView;
}

/** With so many, somebody will want to look for one by its name. */
const MANY = 12;

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'app-cards',
  imports: [EntrySheet, Icon, Portrait, RulesText],
  template: `
    @if (all().length > many) {
      <input
        #box
        class="plain"
        type="search"
        placeholder="Buscar por el nombre"
        aria-label="Buscar por el nombre"
        (input)="words.set(box.value)"
      />
    }
    <ul>
      @for (it of shown(); track it.key) {
        @let times = timesOf(it.key);
        <li [class.picked]="times">
          <div>
            <button type="button" class="pick" [attr.aria-pressed]="!!times" (click)="pick(it.key)">
              @if (it.emblem) {
                <app-portrait [of]="{ name: it.name, emblem: it.emblem }" />
              }
              <span>
                <strong>{{ it.name }}</strong>
                @if (it.detail) {
                  <small>{{ it.detail }}</small>
                }
              </span>
              @if (times > 1) {
                <b>× {{ times }}</b>
              }
              @if (times) {
                <app-icon name="check" />
              }
            </button>
            @if (it.entry || it.text) {
              <button
                type="button"
                class="quiet"
                [attr.aria-expanded]="open() === it.key"
                [attr.aria-label]="'Leer ' + it.name"
                (click)="read(it)"
              >
                <app-icon name="caret" />
              </button>
            }
          </div>
          @if (open() === it.key || (times && it.text)) {
            <section>
              @if (it.text) {
                <app-rules-text [text]="it.text" />
              } @else if (entryOf(it); as entry) {
                <app-entry-sheet [entry]="entry" [titled]="false" />
              }
              @if (times && amount() > 1 && it.entry) {
                <button type="button" class="quiet again" (click)="again(it.key)">
                  Elegirla otra vez
                </button>
              }
            </section>
          }
        </li>
      } @empty {
        <li class="none">{{ all().length ? 'No hay nada así.' : 'Buscando…' }}</li>
      }
    </ul>
  `,
  styles: `
    @use '../hero' as *;

    :host {
      display: grid;
      gap: 0.6rem;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
      align-items: start;
      gap: 0.5rem;
      max-height: var(--cards, 30rem);
      margin: 0;
      padding: 3px;
      overflow: auto;
      list-style: none;
      scrollbar-width: thin;
    }

    li {
      border: 1.5px solid var(--line);
      background: color-mix(in srgb, var(--field) 80%, transparent);

      &.picked {
        border-color: #b57d1c;
        background: color-mix(in srgb, var(--gold) 26%, var(--field));
        box-shadow: 0 0 0 2px #e3b448;
      }

      > div {
        display: flex;
        align-items: center;
      }
    }

    .pick {
      @include bare;

      flex: 1;
      gap: 0.7rem;
      min-width: 0;
      min-height: 3rem;
      padding: 0.3rem 0.7rem;
      line-height: 1.15;

      span {
        flex: 1;
        min-width: 0;
      }

      app-portrait {
        flex: none;
        width: 2.4rem;
        border-width: 2px;
      }

      app-icon {
        flex: none;
        width: 1.3rem;
        color: var(--green);
      }
    }

    strong {
      font-size: 1.12rem;
      font-weight: 700;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 0.97rem;
    }

    .quiet:not(.again) {
      flex: none;
      width: 2.7rem;
      margin: 0;

      app-icon {
        width: 1.3rem;
        transition: transform 0.2s;
      }

      &[aria-expanded='true'] app-icon {
        transform: rotate(180deg);
      }
    }

    section {
      padding: 0 0.8rem 0.6rem;
      font-size: 1.08rem;
      line-height: 1.3;
      animation: open 0.25s;
    }

    .none {
      padding: 0.6rem 0.8rem;
      border: 0;
      background: none;
      color: var(--soft);
    }

    @keyframes open {
      from {
        opacity: 0;
      }
    }
  `,
})
export class Cards {
  readonly all = input.required<readonly Card[]>();
  readonly picked = input.required<readonly string[]>();
  readonly amount = input(1);
  readonly changed = output<string[]>();

  private readonly catalogue = inject(Catalogue);
  protected readonly many = MANY;
  protected readonly words = signal('');
  protected readonly open = signal<string | undefined>(undefined);
  /** The ones that are picked do not go away while somebody looks for another one. */
  protected readonly shown = computed(() => {
    const words = plain(this.words());
    return this.all().filter(
      ({ key, name }) => plain(name).includes(words) || this.picked().includes(key),
    );
  });

  protected timesOf(key: string): number {
    return this.picked().filter((each) => each === key).length;
  }

  protected pick(key: string): void {
    this.changed.emit(toggled(this.picked(), key, this.amount()));
  }

  /** Some of them can be picked several times, such as the one that raises the scores. */
  protected again(key: string): void {
    this.changed.emit([...this.picked(), key]);
  }

  protected read(it: Card): void {
    this.catalogue.bring(it.entry);
    this.open.update((open) => (open === it.key ? undefined : it.key));
  }

  protected entryOf({ entry }: Card) {
    return this.catalogue.entry(entry ?? '');
  }
}
