import { Component, computed, input } from '@angular/core';
import { initialOf } from './pick';
import { Wax } from './wax';

const STAR =
  'M165 142L176.1 173.2L206 159L191.8 188.9L223 200L191.8 211.1L206 241L176.1 226.8L165 258L153.9 226.8L124 241L138.2 211.1L107 200L138.2 188.9L124 159L153.9 173.2Z';
const CORNERS = ['15 15', '315 15) rotate(90', '315 425) rotate(180', '15 425) rotate(270'];

/**
 * A whole campaign as a book. How it is comes in its classes, one after the other, and it moves from one to the next:
 * open, turning (its pages go back to the beginning), shut, tied, sealed, broken (the seal) and loose (the ribbons).
 */
@Component({
  selector: 'app-tome',
  imports: [Wax],
  template: `
    <div class="back"></div>
    <div class="block sheet">
      <i>{{ letter() }}</i>
      @for (line of lines; track $index) {
        <u [style.width.%]="line"></u>
      }
    </div>
    @for (leaf of [0, 1, 2, 3]; track leaf) {
      <div class="leaf sheet" [style.--i]="leaf">
        <i>{{ letter() }}</i>
        @for (line of lines; track $index) {
          <u [style.width.%]="line"></u>
        }
      </div>
    }
    <div class="front">
      <svg viewBox="0 0 330 440">
        <rect x="3" y="3" width="324" height="434" rx="5" fill="#1b3a93" class="edge" />
        <g fill="none" stroke="#e2b043">
          <rect x="15" y="15" width="300" height="410" stroke-width="4" />
          <rect x="23" y="23" width="284" height="394" stroke-width="1.5" />
        </g>
        @for (corner of corners; track corner) {
          <path
            [attr.transform]="'translate(' + corner + ')'"
            d="M0 0h62q-6 34-28 34t-34 28Z"
            class="gilded"
          />
        }
        <path
          d="M165 92L236 200 165 308 94 200Z"
          fill="#132c78"
          stroke="#e2b043"
          stroke-width="3"
        />
        <path [attr.d]="star" class="gilded" />
        <circle cx="165" cy="200" r="25" fill="#fffdf5" class="edge" />
        <text x="165" y="213" text-anchor="middle">{{ letter() }}</text>
      </svg>
      <strong>{{ name() }}</strong>
      <div class="inner">
        @for (line of lines; track $index) {
          <u [style.width.%]="line"></u>
        }
      </div>
    </div>
    <div class="tie down"></div>
    <div class="tie across"></div>
    <app-wax [broken]="isBroken()" />
  `,
  styleUrl: './tome.scss',
  host: { 'aria-hidden': 'true', '[class]': 'how()' },
})
export class Tome {
  readonly name = input.required<string>();
  readonly how = input('open');

  protected readonly letter = computed(() => initialOf(this.name()));
  protected readonly isBroken = computed(() => /\bbroken\b/.test(this.how()));
  protected readonly star = STAR;
  protected readonly corners = CORNERS;
  protected readonly lines = Array.from({ length: 11 }, (_, i) => 60 + ((i * 37) % 36));
}
