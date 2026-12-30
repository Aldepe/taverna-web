import { Component, computed, input } from '@angular/core';
import { EncounterView } from '../../core/api/models';
import { thousands } from '../../core/catalogue/words';
import { difficultyOf, MOST } from '../../core/encounters/difficulty';
import { Icon } from '../codex/icon';

/** How hard an encounter is, on a bar that goes from an easy one to one that nobody should face. */
@Component({
  selector: 'app-weight',
  imports: [Icon],
  template: `
    @let it = difficulty();
    <div class="gauge" aria-hidden="true">
      <i></i><i></i><i></i>
      <span [style.left.%]="(it.weight / most) * 100"><app-icon name="combat" /></span>
    </div>
    <p>
      <b>{{ it.name }}</b>&ngsp;<small>{{ thousands(it.experience) }} PX</small>
    </p>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.45rem;
    }

    .gauge {
      position: relative;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr 0.6fr;
      height: 1rem;
      margin: 0.5rem 1rem;
      border: 1.5px solid var(--outline);
      background: #2b1718;
    }

    i:nth-child(1) {
      background: linear-gradient(#5aa06a, #2a663b);
    }

    i:nth-child(2) {
      border-inline: 1.5px solid var(--outline);
      background: linear-gradient(#eec25a, #c48a1e);
    }

    i:nth-child(3) {
      border-right: 1.5px solid var(--outline);
      background: linear-gradient(#d3513e, #8d1711);
    }

    span {
      position: absolute;
      top: 50%;
      display: grid;
      place-items: center;
      width: 2.2rem;
      height: 2.2rem;
      margin: -1.1rem;
      border: 2.5px solid #e3b448;
      border-radius: 50%;
      outline: 1.5px solid var(--outline);
      color: #fff8e2;
      background: var(--lapis);
      transition: left 0.7s cubic-bezier(0.3, 1.4, 0.4, 1);
    }

    app-icon {
      width: 1.3rem;
    }

    small {
      color: var(--soft);
      font-size: 1.05rem;
    }
  `,
})
export class Weight {
  readonly of = input.required<Pick<EncounterView, 'characters' | 'level' | 'enemies'>>();

  protected readonly most = MOST;
  protected readonly thousands = thousands;
  protected readonly difficulty = computed(() => {
    const { characters, level, enemies } = this.of();
    return difficultyOf(characters, level, enemies);
  });
}
