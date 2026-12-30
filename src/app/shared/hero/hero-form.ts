import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Catalogue } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { Icon } from '../codex/icon';
import { Portrait } from '../codex/portrait';
import { Dialog } from '../dialog/dialog';
import { BeastList } from './beast-list';
import { Trying } from './trying';

/** Whoever knows how to turn into an animal does it here, and here they come back. */
@Component({
  selector: 'app-hero-form',
  imports: [BeastList, Dialog, Icon, Portrait],
  template: `
    @if (hero().whole.play.form) {
      <p class="now">
        <app-icon name="paw" />
        <span>
          Ahora es <strong>{{ beast()?.name ?? 'un animal' }}</strong>. Sus números son los del
          animal, y sus rasgos siguen siendo suyos.
        </span>
        <button type="button" class="small" [disabled]="busy()" (click)="comeBack()">
          Volver a su forma
        </button>
      </p>
    } @else if (hero().whole.numbers.shapeshifting; as shapes) {
      <h2>Formas</h2>
      <div class="shapes" role="group" aria-label="En qué se transforma">
        @for (it of known(); track it.id) {
          <button
            type="button"
            [title]="'Transformarse en ' + it.name"
            [disabled]="busy()"
            (click)="turnInto(it.id)"
          >
            <app-portrait [of]="{ name: it.name, emblem: it.emblem }" />
            {{ it.name }}
          </button>
        }
        <button type="button" class="other" (click)="all.open()">
          {{ known().length ? 'Otro animal' : 'Elegir un animal' }}
        </button>
      </div>
      <app-dialog #all title="¿En qué se transforma?">
        <ng-template>
          <app-beast-list [upTo]="shapes.upTo" (chosen)="all.close(); turnInto($event.id)" />
        </ng-template>
      </app-dialog>
    }
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: block;

      &:empty {
        display: none;
      }
    }

    h2 {
      @include heading;
    }

    .now {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 0.8rem;
      padding: 0.5rem 0.9rem;
      border-left: 5px solid var(--green);
      background: color-mix(in srgb, var(--green) 13%, transparent);
      line-height: 1.2;
      animation: turn 0.6s cubic-bezier(0.3, 1.5, 0.5, 1);

      app-icon {
        flex: none;
        width: 1.7rem;
        color: var(--green);
      }

      span {
        flex: 1 1 12rem;
      }
    }

    .shapes {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;

      button {
        @include bare;

        gap: 0.45rem;
        min-height: 2.5rem;
        padding: 0 0.9rem 0 0.25rem;
        border: 1.5px solid var(--line);
        border-radius: 99px;
        background: var(--field);
        font-weight: 600;
      }

      .other {
        padding: 0 0.9rem;
        border-style: dashed;
        color: var(--blue);
      }

      app-portrait {
        width: 2rem;
        border-width: 2px;
      }
    }

    @keyframes turn {
      from {
        opacity: 0;
        transform: scale(0.9) rotate(-2deg);
      }
    }
  `,
})
export class HeroForm {
  readonly hero = input.required<OwnHero>();

  private readonly catalogue = inject(Catalogue);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly busy = signal(false);
  private readonly all = viewChild<Dialog>('all');

  protected readonly beast = computed(() =>
    this.catalogue.entry(this.hero().whole.play.form?.beast ?? ''),
  );
  /** The ones that they have chosen, once the catalogue has brought them. */
  protected readonly known = computed(() =>
    this.ids().flatMap((id) => {
      const entry = this.catalogue.entry(id);
      return entry ? [{ id, name: entry.name, emblem: emblemOf(entry) }] : [];
    }),
  );
  private readonly ids = computed(() => {
    const { shapeshifting, decisions } = this.hero().whole.numbers;
    const picked = decisions.filter(({ of }) => of === 'BEAST').flatMap(({ picked }) => picked);
    return [...new Set([...(shapeshifting?.known ?? []), ...picked])];
  });

  constructor() {
    effect(() => {
      this.ids().forEach((id) => this.catalogue.bring(id));
      this.catalogue.bring(this.hero().whole.play.form?.beast);
    });
  }

  protected async turnInto(beast: string): Promise<void> {
    this.all()?.close();
    this.busy.set(true);
    await this.trying.to(this.heroes.turnInto(this.hero().id, beast));
    this.busy.set(false);
  }

  protected async comeBack(): Promise<void> {
    this.busy.set(true);
    await this.trying.to(this.heroes.comeBack(this.hero().id));
    this.busy.set(false);
  }
}
