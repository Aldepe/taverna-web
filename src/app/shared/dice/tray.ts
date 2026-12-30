import { Component, inject } from '@angular/core';
import { Edge } from '../../core/api/models';
import { Rolling } from '../../core/dice/rolling';
import { Story } from '../../core/story/story';
import { Trying } from '../hero/trying';

/** Each die by its shape, which is how people tell them apart. */
const DICE: readonly { sides: number; name: string; shape: string }[] = [
  { sides: 4, name: '4', shape: '50,6 96,86 4,86' },
  { sides: 6, name: '6', shape: '12,12 88,12 88,88 12,88' },
  { sides: 8, name: '8', shape: '50,3 93,28 93,72 50,97 7,72 7,28' },
  { sides: 10, name: '10', shape: '50,4 96,42 80,82 50,96 20,82 4,42' },
  {
    sides: 12,
    name: '12',
    shape: '50,3 80,13 97,38 97,64 80,88 50,97 20,88 3,64 3,38 20,13',
  },
  { sides: 20, name: '20', shape: '50,2 92,26 92,74 50,98 8,74 8,26' },
  { sides: 100, name: '%', shape: '50,2 98,50 50,98 2,50' },
];

const EDGES: readonly { edge: Edge; name: string }[] = [
  { edge: 'DISADVANTAGE', name: 'Desventaja' },
  { edge: 'ADVANTAGE', name: 'Ventaja' },
];

/** The dice at hand, for whatever is not on the sheet, and how the next ones are going to be. */
@Component({
  selector: 'app-dice-tray',
  template: `
    <div class="how" role="group" aria-label="Cómo es la próxima tirada">
      @for (each of edges; track each.edge) {
        <button
          type="button"
          [attr.aria-pressed]="rolling.edge() === each.edge"
          (click)="rolling.edge.set(rolling.edge() === each.edge ? 'NONE' : each.edge)"
        >
          {{ each.name }}
        </button>
      }
      @if (story.dm()) {
        <button
          type="button"
          class="secret"
          title="Solo las ves tú, hasta que lo quites"
          [attr.aria-pressed]="rolling.secret()"
          (click)="rolling.secret.set(!rolling.secret())"
        >
          En secreto
        </button>
      }
    </div>
    <div class="dice" role="group" aria-label="Dados sueltos">
      @for (die of dice; track die.sides) {
        <button
          type="button"
          [attr.aria-label]="'Tirar un d' + die.sides"
          [title]="'Tirar un d' + die.sides"
          (click)="roll(die.sides)"
        >
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <polygon [attr.points]="die.shape" />
          </svg>
          <span>{{ die.name }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
      padding: 0.55rem 1.1rem 0.6rem;
      border-top: 2px solid var(--gold);
      background: color-mix(in srgb, var(--gold) 12%, transparent);
    }

    button {
      min-height: 2rem;
      padding: 0;
      outline: 0;
      text-shadow: none;

      &::after {
        display: none;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 2px;
      }
    }

    .how {
      display: flex;

      button {
        flex: 1;
        border: 1.5px solid var(--line);
        border-radius: 0;
        color: var(--ink);
        background: var(--field);
        font-size: 1.05rem;

        + button {
          border-left: 0;
        }

        &[aria-pressed='true'] {
          color: #fff8e2;
          background: linear-gradient(#b8291f, #8d1711);
        }
      }

      .secret[aria-pressed='true'] {
        background: linear-gradient(#4a4657, #2b2833);
      }
    }

    .dice {
      display: flex;
      justify-content: space-between;
      gap: 0.2rem;

      button {
        position: relative;
        flex: 0 1 2.5rem;
        min-height: 0;
        aspect-ratio: 1;
        overflow: visible;
        border: 0;
        color: #fff8e2;
        background: none;
        font: 800 1rem/1 var(--title-font);
        font-variant-numeric: lining-nums;
        transition: transform 0.2s cubic-bezier(0.3, 1.8, 0.5, 1);

        &:hover {
          transform: translateY(-3px) rotate(-8deg);
        }

        &:active {
          transform: scale(0.9);
        }
      }
    }

    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }

    polygon {
      fill: #1e3f90;
      stroke: #e3b448;
      stroke-width: 7;
      stroke-linejoin: round;
    }

    span {
      position: relative;
      text-shadow: 0 1px 2px #0b1640;
    }

    // In a triangle, the middle is lower.
    .dice button:first-child span {
      top: 0.28rem;
    }
  `,
})
export class DiceTray {
  protected readonly rolling = inject(Rolling);
  protected readonly story = inject(Story);
  private readonly trying = inject(Trying);
  protected readonly dice = DICE;
  protected readonly edges = EDGES;

  protected roll(sides: number): void {
    void this.trying.to(this.rolling.loose(`1d${sides}`));
  }
}
