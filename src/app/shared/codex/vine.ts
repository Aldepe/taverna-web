import { Component } from '@angular/core';

/** The plant that climbs along the margin of a page. */
@Component({
  selector: 'app-vine',
  template: `
    <svg width="90" height="100%" aria-hidden="true">
      <pattern id="vine" width="90" height="240" patternUnits="userSpaceOnUse">
        <g class="stem">
          <path d="M45 0C0 40 0 80 45 120S90 200 45 240" />
          <path d="M14 58c18-16 44-10 46 8s-22 24-28 10 10-18 14-8" />
          <path d="M76 178c-18-16-44-10-46 8s22 24 28 10-10-18-14-8" />
          <path d="M30 104c-14 2-20 12-18 20M60 224c14 2 20-8 18-16" />
        </g>
        <g class="leaves">
          <path class="blue" d="M10 30q-10 10 0 24q14-10 0-24ZM80 150q10 10 0 24q-14-10 0-24Z" />
          <path class="red" d="M66 26q16-6 20 8q-14 10-20-8ZM24 146q-16-6-20 8q14 10 20-8Z" />
          <path class="green" d="M58 92q12-8 22 2q-10 12-22-2ZM32 212q-12-8-22 2q10 12 22-2Z" />
          <circle cx="46" cy="70" r="5" />
          <circle cx="44" cy="190" r="5" />
          <circle cx="10" cy="128" r="5" />
          <circle cx="80" cy="206" r="5" />
          <circle cx="70" cy="54" r="3.5" />
          <circle cx="20" cy="174" r="3.5" />
        </g>
      </pattern>
      <rect width="90" height="100%" fill="url(#vine)" />
    </svg>
  `,
  styles: `
    :host {
      position: absolute;
      inset-block: 0;
      width: 90px;
      overflow: hidden;
      pointer-events: none;
      animation: grow 2.2s ease-out both;
    }

    svg {
      display: block;
      transform-origin: 0 0;
    }

    .stem {
      fill: none;
      stroke: light-dark(#2f6e41, #4f9562);
      stroke-width: 3;
      stroke-linecap: round;
    }

    .leaves {
      fill: #e8bb4c;
      stroke: light-dark(#1f1a14, #0c0a10);
      stroke-width: 1.3;
    }

    .blue {
      fill: light-dark(#1b3a93, #5a7fe0);
    }

    .red {
      fill: light-dark(#b8231a, #d9483b);
    }

    .green {
      fill: light-dark(#2f6e41, #4f9562);
    }

    @keyframes grow {
      from {
        clip-path: inset(0 0 100% 0);
      }

      to {
        clip-path: inset(0);
      }
    }

    @media (max-width: 47.5rem) {
      :host {
        width: 46px;
      }

      svg {
        height: calc(100% / 0.51);
        transform: scale(0.51);
      }
    }
  `,
})
export class Vine {}
