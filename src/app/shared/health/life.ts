import { Component, computed, input } from '@angular/core';
import { toneOf } from './health';

/** How much is left of somebody, at a glance. What has just been lost stays a moment longer, to be seen going away. */
@Component({
  selector: 'app-life',
  template: `<i class="ghost"></i><i class="now"></i>`,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 0.5rem;
      overflow: hidden;
      border: 1.5px solid var(--outline);
      border-radius: 3px;
      background: #0b1433;
      box-shadow: 0 0 0 1px #e3b448;
    }

    i {
      position: absolute;
      inset: 0;
      transform: scaleX(var(--part));
      transform-origin: 0;
    }

    .ghost {
      background: #fff3c9;
      transition: transform 0.7s 0.45s cubic-bezier(0.5, 0, 0.3, 1);
    }

    .now {
      background: linear-gradient(#fff5, #fff0 45%, #0003), var(--tone);
      transition:
        transform 0.22s,
        background 0.4s;
    }
  `,
  host: { 'aria-hidden': 'true', '[style.--part]': 'part()', '[style.--tone]': 'tone()' },
})
export class Life {
  /** From 0 to 1. */
  readonly part = input.required<number>();
  protected readonly tone = computed(() => toneOf(this.part()));
}
