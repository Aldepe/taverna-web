import { Component, computed, inject } from '@angular/core';
import { Theme } from '../theme/theme';

@Component({
  selector: 'app-theme-switch',
  template: `
    <button type="button" [attr.aria-label]="label()" [title]="label()" (click)="change($event)">
      <svg viewBox="-24 -24 48 48" aria-hidden="true">
        @if (theme.current() === 'dark') {
          <g class="moon">
            <path d="M7-17A18 18 0 1 0 17 8A15 15 0 0 1 7-17Z" />
            <path class="face" d="M-9-3q3-3 5 0M-7 7q4 3 8 0" />
          </g>
        } @else {
          <g class="sun">
            <path
              d="M0-22L3-13L10-19L9-10L18-13L13-4L22 0L13 4L18 13L9 10L10 19L3 13L0 22L-3 13L-10 19L-9 10L-18 13L-13 4L-22 0L-13-4L-18-13L-9-10L-10-19L-3-13Z"
            />
            <circle r="11" />
            <path class="face" d="M-6-3q2-2 4 0M2-3q2-2 4 0M-4 3q4 3 8 0" />
          </g>
        }
      </svg>
    </button>
  `,
  styles: `
    button {
      width: 3rem;
      min-height: 3rem;
      padding: 0;
      border: 0;
      outline: 0;
      background: none;
    }

    button::after {
      display: none;
    }

    button:focus-visible {
      outline: 3px solid var(--red);
      outline-offset: -2px;
    }

    svg {
      width: 2.4rem;
      overflow: visible;
      fill: url(#gold);
      stroke: var(--outline);
      stroke-width: 1.6;
      stroke-linejoin: round;
    }

    .face {
      fill: none;
      stroke-linecap: round;
    }

    .sun,
    .moon {
      animation: rise 0.8s cubic-bezier(0.3, 1.5, 0.5, 1);
      transition: transform 0.6s;
    }

    button:hover .sun {
      transform: rotate(45deg);
    }

    button:hover .moon {
      transform: rotate(-14deg);
    }

    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(18px) rotate(-60deg);
      }
    }
  `,
})
export class ThemeSwitch {
  protected readonly theme = inject(Theme);
  protected readonly label = computed(() =>
    this.theme.current() === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
  );

  protected change(event: MouseEvent): void {
    const button = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.theme.change({ x: button.x + button.width / 2, y: button.y + button.height / 2 });
  }
}
