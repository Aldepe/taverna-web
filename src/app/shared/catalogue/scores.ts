import { Component, computed, input } from '@angular/core';
import { AbilitiesView } from '../../core/api/models';
import { ABILITIES, modifier, signed } from '../../core/catalogue/words';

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
          <span class="modifier">{{ signed(it.modifier) }}</span>
          <span class="save"
            ><span aria-hidden="true">salv. </span><span class="spoken">salvación </span
            >{{ signed(it.save) }}</span
          >
        </li>
      }
    </ul>
  `,
  styles: `
    @use './sheet' as *;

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
  `,
})
export class Scores {
  readonly of = input.required<AbilitiesView>();

  protected readonly signed = signed;
  protected readonly all = computed(() =>
    ABILITIES.map(([ability, short, name]) => {
      const { score, save } = this.of()[ability];
      return { short, name, score, save, modifier: modifier(score) };
    }),
  );
}
