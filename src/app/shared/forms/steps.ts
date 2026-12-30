import { Component, input, output } from '@angular/core';
import { Icon } from '../codex/icon';

/** A number that goes up and down one by one. */
@Component({
  selector: 'app-steps',
  imports: [Icon],
  template: `
    <button
      type="button"
      [attr.aria-label]="'Menos ' + of()"
      [disabled]="value() <= least()"
      (click)="changed.emit(value() - 1)"
    >
      <app-icon name="farther" />
    </button>
    <b
      ><span class="spoken">{{ of() }}: </span>{{ value() }}</b
    >
    <button
      type="button"
      [attr.aria-label]="'Más ' + of()"
      [disabled]="value() >= most()"
      (click)="changed.emit(value() + 1)"
    >
      <app-icon name="nearer" />
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }

    button {
      position: relative;
      width: 1.6rem;
      min-height: 1.6rem;
      padding: 0.25rem;
      overflow: visible;
      border: 1.5px solid var(--outline);
      border-radius: 50%;
      outline: 0;
      background: var(--lapis);

      // The finger needs more room than the eye.
      &::after {
        inset: -0.35rem -0.2rem;
        background: none;
      }

      &:disabled {
        opacity: 0.35;
      }

      &:focus-visible {
        outline: 3px solid var(--red);
        outline-offset: 1px;
      }
    }

    app-icon {
      width: 100%;
    }

    b {
      min-width: 1.2rem;
      font-variant-numeric: lining-nums;
      text-align: center;
    }
  `,
})
export class Steps {
  /** What it counts, for whoever listens to the page. */
  readonly of = input.required<string>();
  readonly value = input.required<number>();
  readonly least = input(1);
  readonly most = input(40);
  readonly changed = output<number>();
}
