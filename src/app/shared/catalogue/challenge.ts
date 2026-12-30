import { Component, input } from '@angular/core';

/** How dangerous a monster is, or of which level a spell. */
@Component({
  selector: 'app-challenge',
  template: `<small>{{ label() }}</small
    >{{ of() }}`,
  styles: `
    :host {
      position: relative;
      z-index: 0;
      display: grid;
      flex: none;
      justify-items: center;
      align-content: center;
      width: 4.4rem;
      aspect-ratio: 1;
      color: #fff8e2;
      font: 800 1.45rem/0.95 var(--title-font);
      font-variant-numeric: lining-nums;

      &::before {
        content: '';
        position: absolute;
        z-index: -1;
        inset: 16%;
        border: 2.5px solid #e3b448;
        outline: 1.5px solid var(--outline);
        background: linear-gradient(135deg, #c4301f, #7d1610);
        transform: rotate(45deg);
      }
    }

    small {
      font: 700 0.8rem/1 var(--text-font);
    }
  `,
})
export class Challenge {
  readonly of = input.required<string | number>();
  readonly label = input('VD');
}
