import { Component, inject } from '@angular/core';
import { Portrait } from '../codex/portrait';
import { Carrying } from './carrying';

/** What is on its way, under the finger. */
@Component({
  selector: 'app-carried',
  imports: [Portrait],
  template: `
    @if (carrying.now(); as it) {
      <app-portrait
        [of]="it.what"
        [style.left.px]="it.at.x"
        [style.top.px]="it.at.y"
        [style.rotate.deg]="it.tilt"
      />
    }
  `,
  styles: `
    app-portrait {
      position: fixed;
      z-index: 20;
      width: 5.4rem;
      margin: -3.1rem 0 0 -2.7rem;
      box-shadow:
        0 0 0 1.5px var(--outline),
        0 16px 26px #000a;
      pointer-events: none;
      animation: lift 0.18s cubic-bezier(0.3, 1.8, 0.5, 1);
    }

    @keyframes lift {
      from {
        scale: 0.6;
      }
    }
  `,
})
export class Carried {
  protected readonly carrying = inject(Carrying);
}
