import { Component, computed, input } from '@angular/core';
import { Condition } from '../../../core/api/models';
import { CONDITIONS } from './conditions';

/** The wax seal of a state. The exhaustion says its level. */
@Component({
  selector: 'app-seal',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="about().drawing" /></svg>
    @if (level() > 1) {
      <b>{{ level() }}</b>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      place-items: center;
      width: var(--seal, 1.6rem);
      aspect-ratio: 1;
      border-radius: 47% 53% 50% 50% / 52% 48% 52% 48%;
      color: #fff8e2;
      background: radial-gradient(circle at 35% 30%, #fff6, transparent 42%), var(--wax);
      box-shadow:
        0 0 0 1.5px #1f1a14,
        0 2px 4px #0008;
      animation: stamp 0.45s cubic-bezier(0.2, 1.7, 0.4, 1);
    }

    svg {
      width: 68%;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    b {
      position: absolute;
      right: -20%;
      bottom: -20%;
      padding: 0 0.2em;
      border-radius: 50%;
      background: #1f1a14;
      font: 800 0.75rem/1.3 var(--title-font);
      font-variant-numeric: lining-nums;
    }

    @keyframes stamp {
      from {
        opacity: 0;
        transform: scale(2.6) rotate(-24deg);
      }
    }
  `,
  host: { '[style.--wax]': 'about().colour' },
})
export class Seal {
  readonly of = input.required<Condition>();
  readonly level = input(1);
  protected readonly about = computed(() => CONDITIONS[this.of()]);
}
