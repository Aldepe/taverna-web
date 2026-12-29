import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Tools } from '../tools';
import { ring } from './bell';
import { Combat } from './combat';

/** How long the banner is there, in milliseconds. */
const SEEN = 2_600;

/** Says that it is the turn of whoever is looking, with a banner and a short sound. */
@Component({
  selector: 'app-your-turn',
  template: `
    @if (banner(); as name) {
      <p aria-hidden="true">Te toca, {{ name }}</p>
    }
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 5;
      top: 44%;
      left: 50%;
      pointer-events: none;
    }

    p {
      width: max-content;
      max-width: 94vw;
      padding: 0.5rem 3rem 0.75rem;
      border: solid #f0c45a;
      border-width: 3px 0;
      color: #fff3d0;
      background: linear-gradient(#c43226, #a01f18);
      clip-path: polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%);
      font: 750 clamp(1.6rem, 6vw, 2.5rem) / 1.1 var(--title-font);
      text-align: center;
      text-shadow: 0 2px 0 #4a0c08;
      animation: wave 2.6s both;
    }

    @keyframes wave {
      0% {
        opacity: 0;
        transform: translate(-50%, -50%) scaleX(0.1);
      }

      14% {
        opacity: 1;
        transform: translate(-50%, -50%) scaleX(1.06);
      }

      20%,
      82% {
        opacity: 1;
        transform: translate(-50%, -50%);
      }

      to {
        opacity: 0;
        transform: translate(-50%, -80%);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      p {
        transform: translate(-50%, -50%);
      }
    }
  `,
})
export class YourTurn {
  private readonly combat = inject(Combat);
  private readonly tools = inject(Tools);
  protected readonly banner = signal<string | undefined>(undefined);

  /** Each turn is only announced once, also when everything is read again after a cut. */
  private readonly turn = computed(() =>
    this.combat.isMyTurn() ? `${this.combat.round()} ${this.combat.playing()!.id}` : undefined,
  );

  constructor() {
    effect((onCleanup) => {
      if (this.turn()) {
        untracked(() => {
          this.banner.set(this.combat.playing()!.creature.name);
          if (!this.tools.quiet()) {
            ring();
          }
        });
        const gone = setTimeout(() => this.banner.set(undefined), SEEN);
        onCleanup(() => {
          clearTimeout(gone);
          this.banner.set(undefined);
        });
      }
    });
  }
}
