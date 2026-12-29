import { Component, computed, input } from '@angular/core';
import { initialOf, pick } from './pick';

const PAINTS = [
  { frame: '#1b3a93', panel: '#a01f18' },
  { frame: '#a01f18', panel: '#1b3a93' },
  { frame: '#2a663b', panel: '#1b3a93' },
  { frame: '#1b3a93', panel: '#2a663b' },
];

/** The big gilded letter that begins a chapter. */
@Component({
  selector: 'app-initial',
  template: `
    <svg viewBox="0 0 140 140" aria-hidden="true">
      <g stroke="#1f1a14" stroke-width="2">
        <rect x="2" y="2" width="136" height="136" fill="url(#gold)" stroke-width="2.5" />
        <rect x="12" y="12" width="116" height="116" [attr.fill]="paint().frame" />
        <rect x="20" y="20" width="100" height="100" [attr.fill]="paint().panel" stroke="#fff8e2" />
      </g>
      <g fill="none" stroke="#fff8e2" stroke-width="2" stroke-linecap="round" opacity=".9">
        @for (curl of curls; track curl) {
          <path
            [attr.transform]="curl"
            d="M0 0c14-16 36-8 34 8s-22 16-22 4 12-10 12-2M4 -4q-6-12 6-16q8 10-6 16Z"
          />
        }
      </g>
      <g fill="url(#gold)" stroke="#1f1a14" stroke-width="1.5">
        <circle cx="12" cy="12" r="7" />
        <circle cx="128" cy="12" r="7" />
        <circle cx="12" cy="128" r="7" />
        <circle cx="128" cy="128" r="7" />
        <text x="70" y="106" text-anchor="middle">{{ letter() }}</text>
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
      aspect-ratio: 1;
    }

    svg {
      display: block;
    }

    text {
      font: 800 104px var(--title-font);
      stroke-width: 5;
      paint-order: stroke;
    }
  `,
})
export class Initial {
  readonly of = input.required<string>();
  /** What decides the colours, such as an identifier. */
  readonly seed = input('');

  protected readonly letter = computed(() => initialOf(this.of()));
  protected readonly paint = computed(() => PAINTS[pick(this.seed(), PAINTS.length)]);
  protected readonly curls = [
    'translate(24 40) scale(.9)',
    'translate(116 100) scale(.9) rotate(180)',
    'translate(100 26) scale(.8) rotate(90)',
    'translate(40 116) scale(.8) rotate(270)',
  ];
}
