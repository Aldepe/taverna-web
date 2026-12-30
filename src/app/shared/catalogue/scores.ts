import { Component, computed, input, output } from '@angular/core';
import { AbilitiesView } from '../../core/api/models';
import { ABILITIES, modifier, signed } from '../../core/catalogue/words';
import { AbilityKey } from '../../core/heroes/words';

/** What somebody has touched to roll it. */
export interface Rolled {
  kind: 'ABILITY' | 'SAVE';
  key: AbilityKey;
  bonus: number;
}

/** The six abilities of somebody, with what is added to a die for each one and to save themselves. */
@Component({
  selector: 'app-scores',
  template: `
    <ul>
      @for (it of all(); track it.short) {
        <li [class.good]="it.save !== it.modifier">
          <span class="ability"
            ><span aria-hidden="true">{{ it.short }}</span
            ><span class="spoken">{{ it.name }}</span></span
          >
          <b>{{ it.score }}</b>
          @if (rolls()) {
            <button
              type="button"
              class="modifier"
              [attr.aria-label]="'Tirar ' + it.name + ', ' + signed(it.modifier)"
              (click)="rolled.emit({ kind: 'ABILITY', key: it.key, bonus: it.modifier })"
            >
              {{ signed(it.modifier) }}
            </button>
            <button
              type="button"
              class="save"
              [attr.aria-label]="'salv. ' + signed(it.save) + ', salvación de ' + it.name"
              (click)="rolled.emit({ kind: 'SAVE', key: it.key, bonus: it.save })"
            >
              salv. {{ signed(it.save) }}
            </button>
          } @else {
            <span class="modifier">{{ signed(it.modifier) }}</span>
            <span class="save"
              ><span aria-hidden="true">salv. </span><span class="spoken">salvación </span
              >{{ signed(it.save) }}</span
            >
          }
        </li>
      }
    </ul>
  `,
  styles: `
    @use './sheet' as *;
    @use '../hero/hero' as hero;

    :host {
      display: block;
      container-type: inline-size;
    }

    ul {
      @include scores;

      @container (max-width: 30rem) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    button {
      @include hero.bare;

      justify-content: center;
    }
  `,
})
export class Scores {
  readonly of = input.required<AbilitiesView>();
  /** At the table, touching one of them rolls it. */
  readonly rolls = input(false);
  readonly rolled = output<Rolled>();

  protected readonly signed = signed;
  protected readonly all = computed(() =>
    ABILITIES.map(([ability, short, name]) => {
      const { score, save } = this.of()[ability];
      const key = ability.toUpperCase() as AbilityKey;
      return { key, short, name, score, save, modifier: modifier(score) };
    }),
  );
}
