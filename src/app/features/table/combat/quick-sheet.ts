import {
  afterNextRender,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { TokenView } from '../../../core/api/models';
import { Icon } from '../../../shared/codex/icon';
import { ConditionPicker } from '../creature/condition-picker';
import { Creatures } from '../creature/creatures';
import { healthOf } from '../../../shared/health/health';
import { Strike } from '../../../shared/health/strike';
import { Table } from '../table';
import { Combat, Fighter } from './combat';

/** What is needed in the middle of a combat, hanging from an arch: points, states and the place in the order. */
@Component({
  selector: 'app-quick-sheet',
  imports: [Icon, Strike, ConditionPicker],
  template: `
    @let token = of().token;
    <section class="deed" [attr.aria-label]="'Hoja rápida de ' + token.creature.name">
      <header>
        <h2>{{ token.creature.name }}</h2>
        <button type="button" class="quiet" (click)="whole.emit()">Ficha</button>
        <button type="button" class="quiet close" aria-label="Cerrar" (click)="closed.emit()">
          <app-icon name="close" />
        </button>
      </header>
      @if (health(); as it) {
        <p class="health">{{ it }}</p>
        <app-strike
          [who]="token.creature.name"
          (struck)="
            creatures.strike($event.kind, $event.amount, [{ token: token.id, half: false }])
          "
        />
      } @else {
        <p>Sin puntos de golpe. Apúntalos en su ficha.</p>
      }
      <app-condition-picker [token]="token" />
      @if (table.dm() || !combat.round()) {
        <div class="order">
          <label>
            Iniciativa
            <input
              #value
              class="plain"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              maxlength="3"
              [value]="of().initiative ?? ''"
              (change)="write(value)"
            />
          </label>
          @if (of().initiative === undefined) {
            <button type="button" class="quiet" (click)="combat.roll(token.id)">Tirarla</button>
          }
          @if (before(); as other) {
            <button type="button" class="quiet" (click)="combat.playBefore(token.id, other.id)">
              Que juegue antes que {{ other.creature.name }}
            </button>
          }
          @if (table.dm()) {
            <button type="button" class="quiet danger" (click)="leave()">Sacar del combate</button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    @use '../small' as *;

    :host {
      width: min(24.5rem, calc(100vw - 1.25rem));
      animation: hang 0.3s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    section {
      display: grid;
      gap: 0.6rem;
      max-height: calc(100dvh - 10rem);
      padding: 0.8rem 1rem 0.7rem;
      overflow: auto;
      box-shadow:
        inset 0 0 0 4px var(--field),
        inset 0 0 0 5.5px var(--gold),
        0 10px 26px #0009;
      font-size: 1.12rem;
      line-height: 1.25;
    }

    header {
      display: flex;
      align-items: center;
      gap: 0.9rem;
      margin-bottom: -0.7rem;
    }

    h2 {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      font-size: 1.4rem;
      line-height: 1.35;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .close {
      width: 2.4rem;
      margin-right: -0.5rem;
      color: var(--soft);
    }

    app-icon {
      width: 1.3rem;
    }

    .health {
      font-variant-numeric: lining-nums;
      font-weight: 700;
    }

    .order {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 1.1rem;
      border-top: 1.5px solid var(--gold);
    }

    label {
      font-weight: 700;
    }

    .plain {
      width: 3.2rem;
      min-height: 2.3rem;
      margin: 0.45rem 0 0 0.3rem;
      text-align: center;
    }

    @keyframes hang {
      from {
        opacity: 0;
        transform: translateY(-0.8rem);
      }
    }

    @include small {
      section {
        max-height: calc(100dvh - 14rem);
      }
    }
  `,
})
export class QuickSheet {
  protected readonly table = inject(Table);
  protected readonly combat = inject(Combat);
  protected readonly creatures = inject(Creatures);
  readonly of = input.required<Fighter>();
  /** If they tie, who is playing before them. */
  readonly before = input<TokenView>();
  readonly whole = output();
  readonly closed = output();

  protected readonly health = computed(() => healthOf(this.of().token.creature));
  private readonly strike = viewChild(Strike);

  constructor() {
    // With a keyboard, one can write the number at once. A finger would get a keyboard over half of the screen.
    afterNextRender(() => {
      if (matchMedia('(hover: hover)').matches) {
        this.strike()?.focus();
      }
    });
  }

  /** What is not a number changes nothing. */
  protected write(control: HTMLInputElement): void {
    const value = control.value.trim().replace('−', '-');
    if (/^-?\d+$/.test(value)) {
      void this.combat.write(this.of().token.id, Number(value));
    }
    control.value = String(this.of().initiative ?? '');
  }

  protected leave(): void {
    this.combat.leave(this.of());
    this.closed.emit();
  }
}
