import { Component, inject, input } from '@angular/core';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { Trying } from './trying';

/** The star of heroic inspiration. When they have it, it shines. */
@Component({
  selector: 'app-inspiration',
  template: `
    @let has = hero().whole.play.inspired;
    <button
      type="button"
      [attr.aria-pressed]="has"
      aria-label="Inspiración heroica"
      title="Inspiración heroica"
      (click)="change(!has)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5l2.9 6.2 6.7.8-5 4.6 1.4 6.7L12 17.4 6 20.8l1.4-6.7-5-4.6 6.7-.8z" />
      </svg>
    </button>
  `,
  styles: `
    button {
      width: 3rem;
      min-height: 0;
      padding: 0;
      overflow: visible;
      border: 0;
      border-radius: 50%;
      outline: 0;
      background: none;

      &::after {
        display: none;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
      }
    }

    svg {
      display: block;
      width: 100%;
      fill: none;
      stroke: var(--soft);
      stroke-width: 1.4;
      transition: transform 0.4s cubic-bezier(0.3, 1.8, 0.5, 1);
    }

    [aria-pressed='true'] svg {
      fill: url(#gold);
      stroke: #1f1a14;
      filter: drop-shadow(0 0 7px #ffd76a);
      transform: rotate(72deg) scale(1.08);
    }
  `,
})
export class Inspiration {
  readonly hero = input.required<OwnHero>();
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);

  protected change(inspired: boolean): void {
    void this.trying.to(this.heroes.play(this.hero().id, { inspired }));
  }
}
