import { Component, inject, input } from '@angular/core';
import { Condition, CreatureView } from '../../core/api/models';
import { Characters } from '../../core/heroes/characters';
import { Icon } from '../codex/icon';
import { ALL_CONDITIONS, CONDITIONS, MOST_TIRED } from '../health/conditions';
import { Seal } from '../health/seal';
import { Trying } from './trying';

/** What is wrong with them now. It is the same as on the table. */
@Component({
  selector: 'app-hero-states',
  imports: [Icon, Seal],
  template: `
    <ul>
      @for (state of creature().states; track state.condition) {
        <li [title]="conditions[state.condition].what">
          <app-seal [of]="state.condition" [level]="state.level" />
          <span>{{ conditions[state.condition].name }}</span>
          <button
            type="button"
            class="quiet"
            [attr.aria-label]="'Quitar ' + conditions[state.condition].name"
            (click)="takeAway(state.condition, state.level)"
          >
            <app-icon name="close" />
          </button>
        </li>
      }
      <li class="new">
        <select #which aria-label="Ponerle un estado" (change)="put(which)">
          <option value="">+ Estado</option>
          @for (each of all; track each) {
            <option [value]="each">{{ conditions[each].name }}</option>
          }
        </select>
      </li>
    </ul>
  `,
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem 0.6rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 2.1rem;
      padding: 0.1rem 0.2rem 0.1rem 0.5rem;
      border: 1.5px solid var(--line);
      background: color-mix(in srgb, var(--field) 80%, transparent);
      font-weight: 600;
    }

    .new {
      padding: 0;
      border-style: dashed;
      border-color: color-mix(in srgb, var(--line) 55%, transparent);
    }

    select {
      min-height: 2rem;
      padding: 0 0.4rem;
      border: 0;
      color: var(--soft);
      background: none;
      font-size: 1.05rem;

      option {
        color: var(--ink);
        background: var(--field);
      }
    }

    .quiet {
      width: 1.9rem;
      min-height: 1.9rem;
      margin: 0;
      color: var(--soft);

      app-icon {
        width: 1.05rem;
      }
    }
  `,
})
export class HeroStates {
  readonly creature = input.required<CreatureView>();

  private readonly characters = inject(Characters);
  private readonly trying = inject(Trying);
  protected readonly conditions = CONDITIONS;
  protected readonly all = ALL_CONDITIONS;

  /** Being tired once more is worse, and the others are only once. */
  protected put(which: HTMLSelectElement): void {
    const condition = which.value as Condition;
    which.value = '';
    if (condition) {
      const { level = 0 } =
        this.creature().states.find((state) => state.condition === condition) ?? {};
      const next = condition === 'EXHAUSTION' ? Math.min(MOST_TIRED, level + 1) : 1;
      void this.trying.to(this.characters.putState(this.creature().id, condition, next));
    }
  }

  protected takeAway(condition: Condition, level: number): void {
    const { id } = this.creature();
    void this.trying.to(
      condition === 'EXHAUSTION' && level > 1
        ? this.characters.putState(id, condition, level - 1)
        : this.characters.takeStateAway(id, condition),
    );
  }
}
