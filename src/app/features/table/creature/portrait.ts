import { Component, computed, input } from '@angular/core';
import { CreatureView } from '../../../core/api/models';
import { armsOf } from '../../../shared/codex/arms';
import { initialOf } from '../../../shared/codex/pick';
import { address } from '../board/table-images';
import { familyOf } from '../token-look';

let portraits = 0;

/** The medal of a creature, the same one that it has on the map: its image, or its letter over its colours. */
@Component({
  selector: 'app-portrait',
  template: `
    @if (of().image; as image) {
      <img [src]="address(image)" alt="" draggable="false" />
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

    img,
    svg {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    text {
      font: 800 41px var(--title-font);
    }
  `,
})
export class Portrait {
  readonly of = input.required<CreatureView>();

  protected readonly address = address;
  protected readonly clip = `portrait-${++portraits}`;
  protected readonly letter = computed(() => initialOf(this.of().name));
  protected readonly arms = computed(() => armsOf(familyOf(this.of().name)));
}
