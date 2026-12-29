import { Component } from '@angular/core';
import { Wax } from '../../../shared/codex/wax';

/** The seal of a secret, which breaks in front of everybody. Whoever does not want things that move never sees it. */
@Component({
  selector: 'app-breaking-seal',
  imports: [Wax],
  template: `<app-wax />`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      background: radial-gradient(circle, #000b, transparent 60%);
      pointer-events: none;
      animation: flash 1.9s both;

      @media (prefers-reduced-motion: reduce) {
        display: none;
      }
    }

    app-wax {
      width: min(17rem, 46cqw);
      animation: shiver 0.6s 0.1s both;
    }

    :host ::ng-deep .left {
      animation: fall-left 1s 0.65s cubic-bezier(0.5, 0, 0.8, 0.6) both;
    }

    :host ::ng-deep .right {
      animation: fall-right 1s 0.65s cubic-bezier(0.5, 0, 0.8, 0.6) both;
    }

    @keyframes flash {
      0%,
      100% {
        opacity: 0;
      }

      12%,
      72% {
        opacity: 1;
      }
    }

    @keyframes shiver {
      20%,
      70% {
        transform: rotate(-6deg) scale(1.05);
      }

      45% {
        transform: rotate(7deg) scale(1.06);
      }
    }

    @keyframes fall-left {
      14% {
        transform: translate(-3px, 1px) rotate(-3deg);
      }

      to {
        opacity: 0;
        transform: translate(-60px, 90px) rotate(-60deg);
      }
    }

    @keyframes fall-right {
      14% {
        transform: translate(3px, 1px) rotate(3deg);
      }

      to {
        opacity: 0;
        transform: translate(60px, 100px) rotate(52deg);
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class BreakingSeal {}
