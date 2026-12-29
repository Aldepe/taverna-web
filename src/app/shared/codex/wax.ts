import { Component, input } from '@angular/core';

let seals = 0;

const EDGE =
  'M50 6c10-3 16 5 24 8s17 5 19 15-3 16-1 24-1 18-10 23-13 13-23 15-17-5-26-6-19-4-23-13 0-17-2-26 0-18 8-24 12-8 18-13 9-5 16-3Z';
const STAR = 'M50 27l6 13.5 14.5 1.6-10.8 9.9 3 14.3L50 59l-12.7 7.3 3-14.3-10.8-9.9L44 40.5Z';
const CRACK = 'M46 -6L56 16 42 30 58 46 44 60 60 74 48 108';

/** The wax that closes a secret. When it is broken, the two halves come apart. */
@Component({
  selector: 'app-wax',
  template: `
    <svg viewBox="-4 -4 108 108" aria-hidden="true">
      <clipPath [attr.id]="id + '-left'"><path [attr.d]="crack + 'L-20 108V-20Z'" /></clipPath>
      <clipPath [attr.id]="id + '-right'"><path [attr.d]="crack + 'L120 108V-20Z'" /></clipPath>
      @for (half of ['left', 'right']; track half) {
        <g [class]="half">
          <g [attr.clip-path]="'url(#' + id + '-' + half + ')'">
            <path [attr.d]="edge" fill="#a01f18" stroke="#5a0d09" stroke-width="2.5" />
            <circle cx="50" cy="50" r="28" fill="none" stroke="#0004" stroke-width="5" />
            <circle cx="50" cy="49" r="28" fill="none" stroke="#fff3" stroke-width="2" />
            <path [attr.d]="star" fill="#0003" stroke="#ffb9a055" stroke-width="2" />
            <path
              d="M22 26q10-12 24-13"
              fill="none"
              stroke="#fff6"
              stroke-width="4"
              stroke-linecap="round"
            />
          </g>
        </g>
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      aspect-ratio: 1;
      filter: drop-shadow(0 2px 3px #0005);
    }

    svg {
      display: block;
      overflow: visible;
    }

    .left,
    .right {
      transform-origin: 50% 50%;
      transition: transform 0.7s cubic-bezier(0.3, 1.4, 0.5, 1);
    }

    :host(.broken) .left {
      transform: translate(-9px, 5px) rotate(-13deg);
    }

    :host(.broken) .right {
      transform: translate(9px, 7px) rotate(11deg);
    }
  `,
  host: { '[class.broken]': 'broken()' },
})
export class Wax {
  readonly broken = input(false);
  protected readonly id = `wax-${++seals}`;
  protected readonly edge = EDGE;
  protected readonly star = STAR;
  protected readonly crack = CRACK;
}
