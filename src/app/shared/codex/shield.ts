import { Component, computed, input } from '@angular/core';
import { armsOf } from './arms';
import { initialOf } from './pick';

let shields = 0;

/** The coat of arms of a person. It comes out of their identifier, so everybody sees the same one. */
@Component({
  selector: 'app-shield',
  template: `
    <svg viewBox="0 0 88 108" aria-hidden="true">
      <clipPath [attr.id]="clip"><path d="M4 4H84V54Q82 88 44 104Q6 88 4 54Z" /></clipPath>
      <g [attr.clip-path]="'url(#' + clip + ')'">
        <rect width="88" height="108" [attr.fill]="arms().colour" />
        <path [attr.d]="arms().shape" [attr.fill]="arms().metal" />
      </g>
      <g fill="none">
        <path d="M4 4H84V54Q82 88 44 104Q6 88 4 54Z" stroke="#1f1a14" stroke-width="7" />
        <path d="M4 4H84V54Q82 88 44 104Q6 88 4 54Z" stroke="url(#gold)" stroke-width="3.5" />
      </g>
      <circle cx="44" cy="46" r="23" fill="#fffdf5" stroke="#1f1a14" stroke-width="2.5" />
      <text x="44" y="58" text-anchor="middle" fill="#1f1a14">{{ letter() }}</text>
    </svg>
  `,
  styles: `
    :host {
      display: block;
      aspect-ratio: 88 / 108;
    }

    svg {
      display: block;
    }

    text {
      font: 800 34px var(--title-font);
    }
  `,
})
export class Shield {
  readonly name = input.required<string>();
  readonly seed = input.required<string>();

  protected readonly clip = `shield-${++shields}`;
  protected readonly letter = computed(() => initialOf(this.name()));
  protected readonly arms = computed(() => armsOf(this.seed()));
}
