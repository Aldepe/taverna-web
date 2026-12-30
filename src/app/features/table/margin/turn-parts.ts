import { Component, computed, inject, input } from '@angular/core';
import { Heroes, OwnHero } from '../../../core/heroes/heroes';
import { Trying } from '../../../shared/hero/trying';
import { Combat } from '../combat/combat';
import { Table } from '../table';

/** The server gives them back when their next turn begins. */
const PARTS = [
  { key: 'turn/action', name: 'Acción', whole: 'Acción' },
  { key: 'turn/bonus-action', name: 'Adicional', whole: 'Acción adicional' },
  { key: 'turn/reaction', name: 'Reacción', whole: 'Reacción' },
] as const;

/** What a character can only do once in each turn. It is only there during a combat. */
@Component({
  selector: 'app-turn-parts',
  template: `
    @if (isFighting()) {
      <div role="group" aria-label="Su turno">
        @for (it of parts; track it.key) {
          @let isSpent = !!hero().whole.play.used[it.key];
          <button
            type="button"
            [attr.aria-pressed]="isSpent"
            [title]="it.whole + (isSpent ? ', gastada' : ', sin gastar')"
            (click)="spend(it.key, !isSpent)"
          >
            <i></i><span>{{ it.name }}</span>
          </button>
        }
      </div>
    }
  `,
  styles: `
    @use '../../../shared/hero/hero' as *;

    :host(:empty) {
      display: none;
    }

    div {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.4rem;
    }

    button {
      @include bare;

      justify-content: center;
      gap: 0.45rem;
      min-height: 2.4rem;
      padding: 0.1rem 0.3rem;
      border: 1.5px solid var(--line);
      background: var(--field);
      font-size: 1.02rem;
      font-weight: 600;
      transition: opacity 0.25s;
    }

    // A light that goes out.
    i {
      flex: none;
      width: 0.85rem;
      aspect-ratio: 1;
      border: 1.5px solid var(--ink);
      border-radius: 50%;
      background: radial-gradient(circle at 35% 30%, #fff, #f0c14b 45%, #b9791a);
      box-shadow: 0 0 7px #f0c14bcc;
      transition:
        background 0.25s,
        box-shadow 0.25s;
    }

    [aria-pressed='true'] {
      i {
        background: none;
        box-shadow: none;
      }

      span {
        color: var(--soft);
        text-decoration: line-through;
      }
    }
  `,
})
export class TurnParts {
  readonly hero = input.required<OwnHero>();

  private readonly heroes = inject(Heroes);
  private readonly table = inject(Table);
  private readonly combat = inject(Combat);
  private readonly trying = inject(Trying);
  protected readonly parts = PARTS;

  protected readonly isFighting = computed(() => {
    const { id } = this.hero();
    return (
      this.combat.round() > 0 &&
      [...this.table.tokens().values()].some(
        (token) => token.creature.id === id && this.combat.has(token.id),
      )
    );
  });

  protected spend(key: string, isSpent: boolean): void {
    void this.trying.to(this.heroes.play(this.hero().id, { used: { [key]: Number(isSpent) } }));
  }
}
