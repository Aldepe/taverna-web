import { Component, computed, input, output } from '@angular/core';
import { DecisionView, HeroNumbersView } from '../../../core/api/models';
import { signed } from '../../../core/catalogue/words';
import { ABILITY_NAMES, AbilityKey } from '../../../core/heroes/words';
import { Steps } from '../../forms/steps';

/** Some points to share out among the abilities. Each one is there as many times as points it gets. */
@Component({
  selector: 'app-points',
  imports: [Steps],
  template: `
    <ul>
      @for (it of abilities(); track it.key) {
        <li [class.raised]="it.points">
          <h4>{{ it.name }}</h4>
          <b>{{ it.score }}</b>
          <span>{{ signed(it.modifier) }}</span>
          <app-steps
            [of]="it.name"
            [value]="it.points"
            [least]="0"
            [most]="decision().amount"
            (changed)="give(it.key, $event)"
          />
        </li>
      }
    </ul>
    @if (isOfABackground()) {
      <p>Lo normal es sumar 2 a una y 1 a otra, o 1 a tres.</p>
    }
  `,
  styles: `
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
      gap: 0.5rem;
      max-width: 54rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: grid;
      justify-items: center;
      gap: 0.15rem;
      padding: 0.4rem 0.5rem 0.6rem;
      border: 1.5px solid var(--line);
      border-top: 4px solid var(--red);
      background: color-mix(in srgb, var(--field) 80%, transparent);
      font-variant-numeric: lining-nums;
      line-height: 1.1;
      transition: background 0.3s;

      &.raised {
        background: color-mix(in srgb, var(--gold) 34%, var(--field));
      }
    }

    h4 {
      margin: 0;
      color: var(--red);
      font: 750 1.05rem/1.2 var(--title-font);
    }

    b {
      font: 800 1.9rem/1 var(--title-font);
    }

    p {
      margin-top: 0.5rem;
      color: var(--soft);
      font-size: 1.08rem;
    }
  `,
})
export class Points {
  readonly decision = input.required<DecisionView>();
  readonly numbers = input.required<HeroNumbersView>();
  readonly changed = output<string[]>();

  protected readonly signed = signed;
  protected readonly isOfABackground = computed(() => this.decision().kind === 'BACKGROUND');
  protected readonly abilities = computed(() => {
    const { which, picked } = this.decision();
    return this.numbers()
      .abilities.filter(({ ability }) => !which.length || which.includes(ability))
      .map(({ ability, score, modifier }) => ({
        ...{ key: ability, name: ABILITY_NAMES[ability].name, score: score.total, modifier },
        points: picked.filter((each) => each === ability).length,
      }));
  });

  protected give(ability: AbilityKey, points: number): void {
    const others = this.decision().picked.filter((each) => each !== ability);
    this.changed.emit([...others, ...Array.from({ length: points }, () => ability)]);
  }
}
