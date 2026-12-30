import { Component, computed, inject, input, signal } from '@angular/core';
import { Condition, TokenView } from '../../../core/api/models';
import { Combat } from '../combat/combat';
import { ALL_CONDITIONS, CONDITIONS, MOST_TIRED } from '../../../shared/health/conditions';
import { Creatures } from './creatures';

/** How long a state can last, in turns of whoever suffers it. */
const ROUNDS = [1, 2, 3, 5, 10];

/** The seals of the fifteen states. Pressing one puts it or takes it away, and below is what it does. */
@Component({
  selector: 'app-condition-picker',
  template: `
    <div class="grid" role="group" [attr.aria-label]="'Estados de ' + token().creature.name">
      @for (each of all; track each) {
        <button
          type="button"
          [attr.aria-pressed]="has().has(each)"
          [style.--wax]="conditions[each].colour"
          (click)="toggle(each)"
          (pointerenter)="looking.set(each)"
          (focus)="looking.set(each)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path [attr.d]="conditions[each].drawing" />
          </svg>
          {{ conditions[each].name }}
        </button>
      }
    </div>
    <div class="about">
      @if (looking(); as it) {
        <p>
          <b>{{ conditions[it].name }}.</b> {{ conditions[it].what }}
        </p>
        @if (has().get(it); as state) {
          @if (it === 'EXHAUSTION') {
            <div class="choice" role="group" aria-label="Nivel de cansancio">
              <span aria-hidden="true">Nivel</span>
              @for (level of levels; track level) {
                <button
                  type="button"
                  [attr.aria-pressed]="level === state.level"
                  [attr.aria-label]="'Nivel ' + level"
                  (click)="creatures.putState(token().id, it, level)"
                >
                  {{ level }}
                </button>
              }
            </div>
          } @else if (combat.has(token().id)) {
            <div class="choice" role="group" aria-label="Cuánto dura, en asaltos">
              <span aria-hidden="true">Asaltos</span>
              @for (some of rounds; track some) {
                <button
                  type="button"
                  [attr.aria-pressed]="combat.turnsLeft(state, token().id) === some"
                  [attr.aria-label]="some === 1 ? 'Un asalto' : some + ' asaltos'"
                  (click)="creatures.putState(token().id, it, 1, some)"
                >
                  {{ some }}
                </button>
              }
              <button
                type="button"
                class="long"
                [attr.aria-pressed]="state.lastRound === undefined"
                (click)="creatures.putState(token().id, it, 1)"
              >
                Sin fin
              </button>
            </div>
          }
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 0.35rem 0;
    }

    .grid button {
      flex-direction: column;
      gap: 0.15rem;
      min-height: 0;
      padding: 0.15rem 0;
      border: 0;
      border-radius: 4px;
      outline: 0;
      overflow: visible;
      color: var(--ink);
      background: none;
      font-size: clamp(0.72rem, 3.1vw, 0.86rem);
      font-weight: 600;
      line-height: 1.1;
      letter-spacing: -0.02em;
      text-shadow: none;

      &::after {
        display: none;
      }

      &:focus-visible {
        outline: 3px solid var(--blue);
        outline-offset: 0;
      }
    }

    svg {
      width: 2.2rem;
      padding: 0.42rem;
      border: 1.5px solid var(--line);
      border-radius: 50%;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition:
        color 0.15s,
        background 0.15s,
        transform 0.15s;
    }

    @media (hover: hover) {
      .grid button:hover svg {
        transform: rotate(-6deg) scale(1.08);
      }
    }

    .grid [aria-pressed='true'] {
      font-weight: 800;

      svg {
        color: #fff8e2;
        background: var(--wax);
        box-shadow: 0 0 0 2.5px var(--gold);
      }
    }

    // It does not jump when another one is shorter.
    .about {
      min-height: 5.6rem;
      margin-top: 0.4rem;
      padding-top: 0.4rem;
      border-top: 1.5px solid var(--gold);
      font-size: 1.02rem;
      line-height: 1.25;
    }

    .choice {
      display: flex;
      align-items: center;
      gap: 0.3rem;
      margin-top: 0.35rem;

      span {
        margin-right: 0.2rem;
        font-weight: 700;
      }

      button {
        width: 2.1rem;
        min-height: 2.1rem;
        padding: 0;
        border: 1.5px solid var(--line);
        outline: 0;
        color: var(--ink);
        background: none;
        font-size: 1.05rem;
        text-shadow: none;

        &[aria-pressed='true'] {
          color: var(--on-lapis);
          background: var(--lapis);
        }

        &:focus-visible {
          outline: 3px solid var(--blue);
          outline-offset: 1px;
        }
      }

      .long {
        width: auto;
        padding: 0 0.5rem;
      }
    }
  `,
})
export class ConditionPicker {
  protected readonly creatures = inject(Creatures);
  protected readonly combat = inject(Combat);
  readonly token = input.required<TokenView>();

  protected readonly all = ALL_CONDITIONS;
  protected readonly conditions = CONDITIONS;
  protected readonly rounds = ROUNDS;
  protected readonly levels = Array.from({ length: MOST_TIRED }, (_, i) => i + 1);
  protected readonly looking = signal<Condition | undefined>(undefined);
  protected readonly has = computed(
    () => new Map(this.token().creature.states.map((state) => [state.condition, state])),
  );

  protected toggle(condition: Condition): void {
    this.looking.set(condition);
    void (this.has().has(condition)
      ? this.creatures.takeStateAway(this.token().id, condition)
      : this.creatures.putState(this.token().id, condition));
  }
}
