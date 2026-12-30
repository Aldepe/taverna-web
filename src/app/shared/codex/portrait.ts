import { Component, computed, inject, input } from '@angular/core';
import { EmblemView } from '../../core/api/models';
import { address } from '../images/address';
import { Drawings } from '../medal/drawings';
import { ENAMELS } from '../medal/enamels';
import { armsOf } from './arms';
import { familyOf, initialOf } from './pick';

let portraits = 0;

/**
 * The medal of somebody, the same one that they have on the map: their image, the drawing of a monster in gold over its
 * enamel, or their letter over their colours.
 */
@Component({
  selector: 'app-portrait',
  template: `
    @if (of().image; as image) {
      <img [src]="address(image)" alt="" draggable="false" />
    } @else if (of().emblem; as emblem) {
      <svg class="drawing" viewBox="0 0 512 512" aria-hidden="true">
        @if (drawings.outline(emblem.drawing); as outline) {
          <g transform="translate(92 92) scale(.64)">
            <path class="ink" [attr.d]="outline" />
            <path fill="url(#gold)" [attr.d]="outline" />
          </g>
        }
      </svg>
    } @else {
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <clipPath [attr.id]="clip"><circle cx="50" cy="50" r="50" /></clipPath>
        <g [attr.clip-path]="'url(#' + clip + ')'">
          <rect width="100" height="100" [attr.fill]="arms().colour" />
          <path
            transform="translate(1.6 -8) scale(1.1)"
            [attr.d]="arms().shape"
            [attr.fill]="arms().metal"
          />
        </g>
        <circle cx="50" cy="50" r="27" fill="#fffdf5" stroke="#1f1a14" stroke-width="2.6" />
        <text x="50" y="64.5" text-anchor="middle" fill="#1f1a14">{{ letter() }}</text>
      </svg>
    }
  `,
  styles: `
    :host {
      display: block;
      aspect-ratio: 1;
      overflow: hidden;
      border: 3px solid #e3b448;
      border-radius: 50%;
      background: #fffdf5;
      box-shadow:
        0 0 0 1.5px var(--outline),
        0 3px 7px #0007;
    }

    :host(.enamel) {
      background:
        radial-gradient(circle at 36% 26%, #ffffff66, #fff0 48%),
        radial-gradient(circle, #0000 52%, #0008), var(--enamel);
    }

    img,
    svg {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .ink {
      fill: none;
      stroke: #1f1206;
      stroke-width: 26;
      stroke-linejoin: round;
    }

    text {
      font: 800 41px var(--title-font);
    }
  `,
  host: {
    '[class.enamel]': '!!enamel()',
    '[style.--enamel]': 'enamel()',
  },
})
export class Portrait {
  readonly of = input.required<{ name: string; image?: string; emblem?: EmblemView }>();

  protected readonly drawings = inject(Drawings);
  protected readonly address = address;
  protected readonly clip = `portrait-${++portraits}`;
  protected readonly letter = computed(() => initialOf(this.of().name));
  protected readonly arms = computed(() => armsOf(familyOf(this.of().name)));
  protected readonly enamel = computed(() => {
    const { image, emblem } = this.of();
    return emblem && !image ? ENAMELS[emblem.enamel] : undefined;
  });
}
