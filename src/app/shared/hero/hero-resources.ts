import { Component, inject, input } from '@angular/core';
import { ResourceView } from '../../core/api/models';
import { Rolling } from '../../core/dice/rolling';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { comebackOf, plus } from '../../core/heroes/words';
import { Figure } from '../forms/figure';
import { Boxes } from './boxes';
import { Trying } from './trying';

/** What can only be done a few times, and what is spent by points. */
@Component({
  selector: 'app-hero-resources',
  imports: [Boxes, Figure],
  template: `
    @let whole = hero().whole;
    @if (whole.numbers.resources.length) {
      <h2>Lo que se gasta</h2>
      <ul>
        @for (it of whole.numbers.resources; track it.key) {
          @let used = whole.play.used[it.key] || 0;
          <li>
            <strong>{{ it.name }}</strong>
            <span class="how">
              @if (it.roll; as roll) {
                <button
                  type="button"
                  class="chip"
                  [class]="tones[roll.as]"
                  [attr.aria-label]="'Tirar ' + it.name"
                  (click)="throwDice(it)"
                >
                  {{ roll.dice || '' }}{{ plus(roll.bonus) }}
                </button>
              }
              @if (it.pool) {
                <span class="pool">
                  <i [style.width.%]="it.most ? (100 * (it.most - used)) / it.most : 0"></i>
                  <b>
                    <app-figure
                      [value]="it.most - used"
                      [label]="it.name + ', lo que queda'"
                      [most]="it.most"
                      (changed)="use(it, it.most - ($event ?? 0))"
                    />
                    de {{ it.most }}
                  </b>
                </span>
              } @else {
                <app-boxes
                  [what]="it.name"
                  [times]="it.most"
                  [used]="used"
                  (changed)="use(it, $event)"
                />
              }
            </span>
            <small>{{ comebackOf(it) }}</small>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    @use './hero' as *;

    :host {
      display: block;
    }

    h2 {
      @include heading;
    }

    ul {
      @include rows;
    }

    li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 0.7rem;
      padding: 0.28rem 0;
      line-height: 1.15;
    }

    strong {
      font-size: 1.1rem;
      font-weight: 700;
    }

    small {
      grid-column: 1 / -1;
      color: var(--soft);
      font-size: 0.97rem;
    }

    .how {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .chip {
      @include chip;
    }

    app-boxes {
      justify-content: flex-end;
      max-width: 9.5rem;
    }

    .pool {
      position: relative;
      width: 8rem;
      height: 1.6rem;
      border: 1.5px solid var(--outline);
      background: #2b1718;

      i {
        display: block;
        height: 100%;
        background: linear-gradient(#eec25a, #b5790f);
        transition: width 0.4s;
      }

      b {
        position: absolute;
        inset: 0;
        color: #fff;
        font-size: 1rem;
        line-height: 1.45rem;
        text-align: center;
        text-shadow:
          0 1px 2px #000,
          0 0 3px #000;
      }

      app-figure {
        --field: #2b1718;
        --blue: #ffe9a8;
      }
    }
  `,
})
export class HeroResources {
  readonly hero = input.required<OwnHero>();

  private readonly rolling = inject(Rolling);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);
  protected readonly comebackOf = comebackOf;
  protected readonly plus = plus;
  protected readonly tones = { DAMAGE: 'hurt', HEAL: 'heal', TEMPORARY: 'heal', CHECK: 'other' };

  protected use({ key }: ResourceView, used: number): void {
    void this.trying.to(this.heroes.play(this.hero().id, { used: { [key]: used } }));
  }

  /** The server also writes down that it has been spent, unless it goes by points. */
  protected throwDice({ key, name, roll }: ResourceView): void {
    const parts = [{ dice: `${roll?.dice ?? ''}${plus(roll?.bonus ?? 0)}` }];
    void this.trying.to(this.rolling.roll(this.hero().id, { kind: 'EFFECT', key }, name, parts));
  }
}
