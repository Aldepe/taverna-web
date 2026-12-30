import { Component, computed, input, output } from '@angular/core';

/** A box for each time that something can be done. The ones that have been used up have a cross. */
@Component({
  selector: 'app-boxes',
  template: `
    @for (box of boxes(); track $index) {
      <button
        type="button"
        [attr.aria-pressed]="box"
        [attr.aria-label]="what() + ', uso ' + ($index + 1) + ' de ' + times()"
        (click)="changed.emit(box ? used() - 1 : used() + 1)"
      ></button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.3rem;
      vertical-align: -0.15em;
    }

    button {
      position: relative;
      width: 1.15rem;
      min-height: 1.15rem;
      padding: 0;
      overflow: visible;
      border: 2px solid var(--box, var(--red));
      border-radius: 3px;
      outline: 0;
      background: var(--field);
      transition: background 0.2s;

      // The finger needs more room than the eye.
      &::after {
        inset: -0.4rem -0.15rem;
        background: none;
      }

      &::before {
        content: '';
        position: absolute;
        inset: 0;
        background:
          linear-gradient(45deg, #0000 43%, var(--field) 43% 57%, #0000 57%),
          linear-gradient(-45deg, #0000 43%, var(--field) 43% 57%, #0000 57%),
          var(--box, var(--red));
        opacity: 0;
        transform: scale(1.8) rotate(-30deg);
        transition:
          opacity 0.15s,
          transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
      }

      &[aria-pressed='true']::before {
        opacity: 1;
        transform: none;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 2px;
      }
    }
  `,
  host: { role: 'group', '[attr.aria-label]': 'what()' },
})
export class Boxes {
  /** What it is, for whoever listens to the page. */
  readonly what = input.required<string>();
  readonly times = input.required<number>();
  readonly used = input.required<number>();
  readonly changed = output<number>();

  protected readonly boxes = computed(() =>
    Array.from({ length: this.times() }, (_, i) => i < this.used()),
  );
}
