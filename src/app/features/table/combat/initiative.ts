import { Component, inject, input, signal } from '@angular/core';
import { TokenView } from '../../../core/api/models';
import { Rolling } from '../../../core/dice/rolling';
import { Heroes } from '../../../core/heroes/heroes';
import { Icon } from '../../../shared/codex/icon';
import { Trying } from '../../../shared/hero/trying';
import { Combat } from './combat';

/** A combat begins, and this person has not said yet what they have rolled. */
@Component({
  selector: 'app-initiative',
  imports: [Icon],
  template: `
    <form
      class="deed"
      aria-label="Tu iniciativa"
      (submit)="$event.preventDefault(); write(value.value)"
    >
      <app-icon name="die" [class.rolling]="rolling()" />
      <label for="initiative">
        <b>¡A las armas!</b> ¿Qué iniciativa saca {{ token().creature.name }}?
      </label>
      <input
        #value
        id="initiative"
        class="plain"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        maxlength="3"
        placeholder="0"
      />
      <button type="submit">Apuntar</button>
      <button type="button" class="quiet" [disabled]="rolling()" (click)="roll()">
        Que tire Taverna
      </button>
    </form>
  `,
  styles: `
    :host {
      display: block;
      width: max-content;
      max-width: calc(100vw - 1.25rem);
    }

    form {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.4rem 0.9rem;
      padding: 0.7rem 1.2rem;
      box-shadow:
        inset 0 0 0 4px var(--field),
        inset 0 0 0 5.5px var(--gold),
        0 10px 26px #0009;
      font-size: 1.2rem;
      line-height: 1.25;
      animation: unroll 0.5s 0.4s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
    }

    b {
      color: var(--red);
      font: 750 1.35rem/1 var(--title-font);
    }

    app-icon {
      width: 2.4rem;
      color: var(--red);
    }

    .rolling {
      animation: roll 0.7s infinite cubic-bezier(0.3, 0, 0.3, 1);
    }

    .plain {
      width: 3.8rem;
      font: 800 1.4rem/1 var(--title-font);
      font-variant-numeric: lining-nums;
      text-align: center;
    }

    button {
      min-height: 2.75rem;
    }

    @keyframes unroll {
      from {
        opacity: 0;
        clip-path: inset(0 0 100%);
        transform: translateY(-1rem);
      }
    }

    @keyframes roll {
      40% {
        transform: translateY(-1.1rem) rotate(400deg) scale(1.15);
      }

      75% {
        transform: translateY(0) rotate(700deg);
      }

      85% {
        transform: translateY(-0.25rem) rotate(710deg);
      }

      to {
        transform: rotate(720deg);
      }
    }
  `,
})
export class Initiative {
  private readonly combat = inject(Combat);
  private readonly heroes = inject(Heroes);
  private readonly dice = inject(Rolling);
  private readonly trying = inject(Trying);
  readonly token = input.required<TokenView>();
  protected readonly rolling = signal(false);

  protected write(value: string): void {
    const written = value.trim().replace('−', '-');
    if (/^-?\d+$/.test(written)) {
      void this.combat.write(this.token().id, Number(written));
    }
  }

  /** Whoever has a sheet rolls with it, because some of them have advantage. */
  protected async roll(): Promise<void> {
    const { id, creature } = this.token();
    this.rolling.set(true);
    if (this.heroes.whole(creature.id)) {
      const roll = { kind: 'INITIATIVE', key: '' } as const;
      await this.trying.to(this.dice.roll(creature.id, roll, 'Iniciativa'));
    } else {
      await this.combat.roll(id);
    }
    this.rolling.set(false);
  }
}
