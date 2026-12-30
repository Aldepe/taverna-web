import { Component, computed, inject, resource } from '@angular/core';
import { KitView } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { Making, Part } from './making';

const LETTERS = ['A', 'B', 'C', 'D'];

/** What they have when the story begins. All of it can be changed later in their sheet. */
@Component({
  selector: 'app-kit-step',
  template: `
    <h1>¿Con qué empieza?</h1>
    @for (group of groups(); track group.part) {
      <section>
        <h2>{{ group.name }}</h2>
        @if (group.kits.length) {
          <div class="kits" role="group" [attr.aria-label]="'Lo que da ' + group.name">
            @for (kit of group.kits; track $index) {
              <button
                type="button"
                [attr.aria-pressed]="$index === group.chosen"
                (click)="making.take(group.part, $index)"
              >
                <b>{{ letters[$index] }}</b>
                <span>{{ describe(kit) }}</span>
              </button>
            }
          </div>
        } @else {
          <p>{{ group.text || 'No dice con qué empieza.' }}</p>
          <p class="hint">Apúntalo luego en su ficha, en «Equipo».</p>
        }
      </section>
    }
  `,
  styles: `
    @use '../../shared/hero/hero' as *;

    :host {
      display: grid;
      gap: 1.3rem;
      max-width: 54rem;
    }

    h1 {
      font-size: clamp(1.7rem, 3vw, 2.2rem);
    }

    h2 {
      margin-bottom: 0.5rem;
      font-size: 1.35rem;
    }

    .kits {
      display: grid;
      gap: 0.5rem;
    }

    button {
      @include bare;

      gap: 1rem;
      width: 100%;
      min-height: 3.2rem;
      padding: 0.5rem 1rem;
      border: 1.5px solid var(--line);
      background: color-mix(in srgb, var(--field) 85%, transparent);
      font-weight: 500;
      line-height: 1.25;

      b {
        color: var(--red);
        font: 800 1.7rem/1 var(--title-font);
      }

      &[aria-pressed='true'],
      &[aria-pressed='true']:hover {
        background: color-mix(in srgb, var(--gold) 34%, var(--field));
        box-shadow: 0 0 0 3px #e3b448;
      }
    }

    .hint {
      color: var(--soft);
    }
  `,
})
export class KitStep {
  protected readonly making = inject(Making);
  private readonly catalogue = inject(Catalogue);
  protected readonly letters = LETTERS;

  /** The kits only have the identifiers of the things. */
  private readonly names = resource({
    loader: async () => {
      const rows = await this.catalogue.look({ kinds: ['EQUIPMENT'] });
      return new Map(rows.map(({ id, name }) => [id, name]));
    },
  });
  protected readonly groups = computed(() => {
    const parts = [
      { part: 'class' as Part, entry: this.making.heroClass(), chosen: this.making.kits().class },
      {
        part: 'background' as Part,
        entry: this.making.background(),
        chosen: this.making.kits().background,
      },
    ];
    return parts.flatMap(({ part, entry, chosen = 0 }) => {
      const it = entry?.heroClass ?? entry?.background;
      return entry && it
        ? [{ part, chosen, name: entry.name, kits: it.kits, text: it.equipment }]
        : [];
    });
  });

  protected describe({ gold, things }: KitView): string {
    const names = this.names.hasValue() ? this.names.value() : new Map<string, string>();
    const all = things.map(({ thing, name, count }) => {
      const words = (name ?? names.get(thing) ?? '…').toLowerCase();
      return count > 1 ? `${count} × ${words}` : words;
    });
    const text = [...all, ...(gold ? [`${gold} po`] : [])].join(', ');
    return text[0].toUpperCase() + text.slice(1);
  }
}
