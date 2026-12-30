import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { TokenView } from '../../../core/api/models';
import { Rolling } from '../../../core/dice/rolling';
import { Portrait } from '../../../shared/codex/portrait';
import { Combat } from '../combat/combat';
import { Table } from '../table';
import { Tools } from '../tools';

/** Whom the next blow is for, or the next cure. Touching somebody on the map says it too. */
@Component({
  selector: 'app-aiming',
  imports: [Portrait],
  template: `
    @if (all().length) {
      <div role="group" aria-label="A quién">
        <span>{{ target()?.creature?.name || 'A quién' }}</span>
        @for (it of all(); track it.id) {
          <button
            type="button"
            [attr.aria-label]="'A ' + it.creature.name"
            [title]="it.creature.name"
            [attr.aria-pressed]="it.id === rolling.target()"
            [class.fallen]="it.creature.fallen"
            (click)="aim(it)"
          >
            <app-portrait [of]="it.creature" />
          </button>
        }
      </div>
    }
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;
      max-height: 6.4rem;
      padding: 4px 0;
      overflow: auto;
      scrollbar-width: thin;
    }

    span {
      flex: 0 0 100%;
      color: var(--soft);
      font-size: 1.05rem;
      font-weight: 600;
      line-height: 1.1;
    }

    button {
      width: 2.3rem;
      min-height: 2.3rem;
      margin: 0 1px;
      padding: 0;
      overflow: visible;
      border: 0;
      border-radius: 50%;
      outline: 0;
      background: none;
      opacity: 0.75;

      &::after {
        display: none;
      }

      &:hover {
        opacity: 1;
      }

      &[aria-pressed='true'] {
        box-shadow: 0 0 0 3.5px var(--red);
        opacity: 1;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 3px;
      }
    }

    app-portrait {
      width: 100%;
      border-width: 2px;
    }

    .fallen {
      filter: grayscale(1) brightness(0.8);
    }
  `,
})
export class Aiming {
  /** The creature that rolls. It goes at the end, because hardly anybody hits themselves. */
  readonly of = input.required<string>();

  private readonly table = inject(Table);
  private readonly combat = inject(Combat);
  private readonly tools = inject(Tools);
  protected readonly rolling = inject(Rolling);

  protected readonly all = computed(() => {
    const tokens = this.table.tokens();
    const order = new Map(this.combat.order().map(({ token }, i) => [token.id, i]));
    const place = ({ id, creature }: TokenView) =>
      creature.id === this.of() ? 1_000 : (order.get(id) ?? 500);
    return [...tokens.values()].sort(
      (one, other) =>
        place(one) - place(other) ||
        one.creature.name.localeCompare(other.creature.name, 'es', { numeric: true }),
    );
  });
  protected readonly target = computed(() =>
    this.all().find(({ id }) => id === this.rolling.target()),
  );

  constructor() {
    effect(() => {
      const touched = this.tools.chosen();
      if (touched && touched.creature.id !== untracked(this.of)) {
        this.rolling.target.set(touched.id);
      }
    });
    // Whoever is not there any more cannot be hit.
    effect(() => {
      const target = this.rolling.target();
      if (target && !this.table.tokens().has(target)) {
        this.rolling.target.set(undefined);
      }
    });
  }

  /** Again on the same one, and it is for nobody. */
  protected aim({ id }: TokenView): void {
    this.rolling.target.set(this.rolling.target() === id ? undefined : id);
  }
}
