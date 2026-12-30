import { Component, computed, inject, input } from '@angular/core';
import { Rolling } from '../../core/dice/rolling';
import { Heroes, OwnHero } from '../../core/heroes/heroes';
import { Boxes } from './boxes';
import { Trying } from './trying';

const ENOUGH = 3;

/** Whoever has no points left rolls against death in each of their turns. */
@Component({
  selector: 'app-death-saves',
  imports: [Boxes],
  template: `
    @let saves = hero().whole.play.deathSaves;
    <p>
      <strong>{{ words() }}</strong>
    </p>
    <span>
      Éxitos
      <app-boxes
        class="good"
        what="Éxitos contra la muerte"
        [times]="3"
        [used]="saves.successes"
        (changed)="write($event, saves.failures)"
      />
    </span>
    <span>
      Fallos
      <app-boxes
        what="Fallos contra la muerte"
        [times]="3"
        [used]="saves.failures"
        (changed)="write(saves.successes, $event)"
      />
    </span>
    @if (saves.successes < 3 && saves.failures < 3) {
      <button type="button" (click)="roll()">Tirar contra la muerte</button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1.4rem;
      margin-top: 0.7rem;
      padding: 0.6rem 1rem;
      border: 2px solid var(--red);
      background: color-mix(in srgb, var(--red) 10%, var(--field));
    }

    p {
      flex: 1 1 12rem;
      color: var(--red);
    }

    span {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 600;
    }

    .good {
      --box: var(--green);
    }

    button {
      min-height: 2.6rem;
      padding: 0 1rem;
      font-size: 1.1rem;
    }
  `,
})
export class DeathSaves {
  readonly hero = input.required<OwnHero>();

  private readonly rolling = inject(Rolling);
  private readonly heroes = inject(Heroes);
  private readonly trying = inject(Trying);

  protected readonly words = computed(() => {
    const { successes, failures } = this.hero().whole.play.deathSaves;
    if (failures >= ENOUGH) {
      return 'Ha muerto.';
    }
    return successes >= ENOUGH ? 'Está estable, sin sentido.' : 'Se está muriendo.';
  });

  protected write(successes: number, failures: number): void {
    const deathSaves = { successes, failures };
    void this.trying.to(this.heroes.play(this.hero().id, { deathSaves }));
  }

  protected roll(): void {
    const roll = { kind: 'DEATH', key: '' } as const;
    void this.trying.to(this.rolling.roll(this.hero().id, roll, 'Contra la muerte'));
  }
}
