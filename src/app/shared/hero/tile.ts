import { Component, computed, inject, input } from '@angular/core';
import { EmblemView } from '../../core/api/models';
import { Drawings } from '../medal/drawings';
import { ENAMELS } from '../medal/enamels';

/** A drawing in gold on a square of enamel. The medals are for people, and this is for what they have. */
@Component({
  selector: 'app-tile',
  template: `
    <svg viewBox="0 0 512 512" aria-hidden="true">
      @if (drawings.outline(of().drawing); as outline) {
        <path class="ink" [attr.d]="outline" />
        <path fill="url(#gold)" [attr.d]="outline" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
      width: var(--tile, 2.3rem);
      aspect-ratio: 1;
      padding: calc(var(--tile, 2.3rem) * 0.14);
      border: 2px solid #e3b448;
      border-radius: 5px;
      outline: 1px solid var(--outline);
      background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 55%), var(--enamel);
    }

    svg {
      display: block;
      width: 100%;
    }

    .ink {
      fill: none;
      stroke: #1f1206;
      stroke-width: 26;
      stroke-linejoin: round;
    }
  `,
  host: { '[style.--enamel]': 'enamel()' },
})
export class Tile {
  readonly of = input.required<EmblemView>();
  protected readonly drawings = inject(Drawings);
  protected readonly enamel = computed(() => ENAMELS[this.of().enamel]);
}
