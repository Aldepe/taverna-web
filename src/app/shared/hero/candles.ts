import { Component, computed, input, output } from '@angular/core';

/** The slots of a level of spells. Each one is a candle, and the ones that have been spent have gone out. */
@Component({
  selector: 'app-candles',
  template: `
    @for (isOut of all(); track $index) {
      <button
        type="button"
        [attr.aria-pressed]="isOut"
        [attr.aria-label]="what() + ', ' + ($index + 1) + ' de ' + most()"
        (click)="changed.emit(isOut ? used() - 1 : used() + 1)"
      >
        <i></i>
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: flex-end;
      gap: 0.4rem;
      padding-top: 0.8rem;
    }

    button {
      position: relative;
      width: 0.72rem;
      min-height: 0;
      height: 1.4rem;
      padding: 0;
      overflow: visible;
      border: 1px solid #7a5d2a;
      border-radius: 2px 2px 1px 1px;
      outline: 0;
      background: linear-gradient(90deg, #fffbe6, #e8d6a4);
      transition: height 0.3s;

      // The finger needs more room than the eye.
      &::after {
        inset: -0.9rem -0.22rem -0.2rem;
        background: none;
        pointer-events: auto;
      }

      &[aria-pressed='true'] {
        height: 0.85rem;
        filter: grayscale(0.7);

        i {
          opacity: 0;
          transform: scale(0.2);
        }
      }

      &:nth-child(2n) i {
        animation-delay: -0.8s;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 3px;
      }
    }

    :host(.violet) button {
      border-color: #5a2b74;
      background: linear-gradient(90deg, #f3dcff, #b98fd4);
    }

    i {
      position: absolute;
      bottom: calc(100% - 1px);
      left: 50%;
      width: 0.6rem;
      height: 0.85rem;
      margin-left: -0.3rem;
      border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;
      background: radial-gradient(circle at 50% 74%, #fff6c8 18%, #ffbf3a 48%, #e4621a 82%);
      box-shadow: 0 0 9px 2px #ffb84288;
      transform-origin: 50% 100%;
      animation: flame 1.7s infinite alternate ease-in-out;
      transition:
        opacity 0.25s,
        transform 0.25s;
    }

    @keyframes flame {
      to {
        transform: scale(0.88, 1.12) rotate(3deg);
      }
    }
  `,
  host: { role: 'group', '[attr.aria-label]': 'what()' },
})
export class Candles {
  /** What they are, for whoever listens to the page. */
  readonly what = input.required<string>();
  readonly most = input.required<number>();
  readonly used = input.required<number>();
  readonly changed = output<number>();

  protected readonly all = computed(() =>
    Array.from({ length: this.most() }, (_, i) => i < this.used()),
  );
}
