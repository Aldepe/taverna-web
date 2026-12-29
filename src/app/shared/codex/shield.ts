import { Component, computed, input } from '@angular/core';
import { initialOf, pick } from './pick';

const COLOURS = ['#a01f18', '#1b3a93', '#2a663b', '#5a2b74', '#1f1a14'];
const METALS = ['#e8bb4c', '#fff8e2'];

/** How the metal divides the shield. The names are the ones of heraldry. */
const DIVISIONS = {
  pale: 'M4 0H44V108H4Z',
  bend: 'M0 74L72 -8H104L0 108Z',
  chevron: 'M44 34L92 82V108L44 62L-4 108V82Z',
  fess: 'M0 30H88V64H0Z',
  quarterly: 'M0 0H44V50H0ZM44 50H88V108H44Z',
  saltire: 'M-6 6L10 -8L44 34L78 -8L94 6L58 50L94 94L78 108L44 66L10 108L-6 94L30 50Z',
  cross: 'M34 0H54V36H88V58H54V108H34V58H0V36H34Z',
  pile: 'M0 0H88L44 104Z',
};

const SHAPES = Object.values(DIVISIONS);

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
  protected readonly arms = computed(() => ({
    colour: COLOURS[pick(`colour ${this.seed()}`, COLOURS.length)],
    metal: METALS[pick(`metal ${this.seed()}`, METALS.length)],
    shape: SHAPES[pick(`shape ${this.seed()}`, SHAPES.length)],
  }));
}
