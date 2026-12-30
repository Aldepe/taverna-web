import { Component, input, output } from '@angular/core';
import { TokenView } from '../../../core/api/models';
import { Portrait } from '../../../shared/codex/portrait';

/** The monsters that are there, to look at the sheet of another one. */
@Component({
  selector: 'app-medals',
  imports: [Portrait],
  template: `
    <nav aria-label="Los demás monstruos">
      @for (each of of(); track each.id) {
        <button
          type="button"
          [attr.aria-label]="each.creature.name"
          [title]="each.creature.name"
          [attr.aria-pressed]="each.id === chosen()"
          [class.fallen]="each.creature.fallen"
          (click)="picked.emit(each)"
        >
          <app-portrait [of]="each.creature" />
        </button>
      }
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      max-height: 7.2rem;
      padding: 0.6rem 1.1rem;
      overflow: auto;
      border-top: 2px solid var(--gold);
      background: color-mix(in srgb, var(--gold) 12%, transparent);
      scrollbar-width: thin;
    }

    button {
      width: 2.7rem;
      min-height: 2.7rem;
      padding: 0;
      overflow: visible;
      border: 0;
      border-radius: 50%;
      outline: 0;
      background: none;
      opacity: 0.7;
      transition:
        opacity 0.2s,
        transform 0.2s;

      &::after {
        display: none;
      }

      &:hover {
        opacity: 1;
        transform: translateY(-2px);
      }

      &[aria-pressed='true'] {
        box-shadow: 0 0 0 4px var(--red);
        opacity: 1;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 3px;
      }
    }

    app-portrait {
      width: 100%;
      border-width: 2.5px;
    }

    .fallen {
      filter: grayscale(1) brightness(0.8);
    }
  `,
})
export class Medals {
  readonly of = input.required<readonly TokenView[]>();
  readonly chosen = input<string>();
  readonly picked = output<TokenView>();
}
