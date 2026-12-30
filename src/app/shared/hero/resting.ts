import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Rolling } from '../../core/dice/rolling';
import { Characters } from '../../core/heroes/characters';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { plus } from '../../core/heroes/words';
import { Trying } from './trying';

/** A short rest, where they can use some of their dice to get better, or a long one, when everything comes back. */
@Component({
  selector: 'app-resting',
  template: `
    <section>
      <h3>Corto</h3>
      <p>Una hora. Vuelve lo que vuelve con un descanso corto, y puede gastar dados de golpe.</p>
      @if (health(); as now) {
        <p>
          Ahora tiene <strong>{{ now.current }} de {{ now.max }}</strong> puntos de golpe.
        </p>
      }
      <p class="dice">
        @for (it of dice(); track it.sides) {
          <button type="button" [disabled]="!it.left" (click)="heal(it.sides)">
            Tirar 1d{{ it.sides }}{{ plus(constitution()) }}
            <small>{{ it.left ? 'quedan ' + it.left : 'no quedan' }}</small>
          </button>
        }
      </p>
      <button type="button" [disabled]="busy()" (click)="rest('SHORT')">
        Terminar el descanso corto
      </button>
    </section>
    <section>
      <h3>Largo</h3>
      <p>
        Ocho horas. Recupera los puntos de golpe, los dados, los espacios de conjuro y todo lo que
        se gasta.
      </p>
      <button type="button" [disabled]="busy()" (click)="rest('LONG')">Descanso largo</button>
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.3rem;
    }

    section {
      display: grid;
      gap: 0.6rem;
    }

    h3 {
      color: var(--red);
      font-size: 1.35rem;
    }

    .dice {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;

      button {
        flex-direction: column;
        min-height: 2.9rem;
        padding: 0.2rem 1rem;
        background: linear-gradient(#34804a, #1f5a31);
        font-size: 1.1rem;
        text-shadow: 0 1px 2px #0d3018;
      }

      small {
        font-weight: 500;
      }
    }
  `,
})
export class Resting {
  readonly hero = input.required<OwnHero>();
  readonly done = output();

  private readonly characters = inject(Characters);
  private readonly heroes = inject(Heroes);
  private readonly rolling = inject(Rolling);
  private readonly trying = inject(Trying);
  protected readonly plus = plus;
  protected readonly busy = signal(false);

  protected readonly health = computed(() => {
    const health = this.characters.of(this.hero().id)?.health;
    return health?.type === 'NUMBERS' ? health : undefined;
  });
  protected readonly constitution = computed(
    () =>
      this.hero().whole.numbers.abilities.find(({ ability }) => ability === 'CONSTITUTION')
        ?.modifier ?? 0,
  );
  protected readonly dice = computed(() => {
    const { numbers, play } = this.hero().whole;
    return numbers.hitDice.map(({ sides, count }) => ({
      sides,
      left: count - (play.hitDice[sides] ?? 0),
    }));
  });

  protected heal(sides: number): void {
    const parts = [{ dice: `1d${sides}${plus(this.constitution())}` }];
    const roll = { kind: 'HIT_DIE', key: `${sides}` } as const;
    void this.trying.to(this.rolling.roll(this.hero().id, roll, 'Dado de golpe', parts));
  }

  protected async rest(kind: 'SHORT' | 'LONG'): Promise<void> {
    this.busy.set(true);
    if (await this.trying.to(this.heroes.rest(this.hero().id, kind))) {
      this.done.emit();
    }
    this.busy.set(false);
  }
}
