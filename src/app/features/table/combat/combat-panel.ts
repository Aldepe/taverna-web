import { Component, computed, inject, linkedSignal } from '@angular/core';
import { HealthShown, TokenView } from '../../../core/api/models';
import { Creatures } from '../creature/creatures';
import { SHOWN } from '../../../shared/health/health';
import { Portrait } from '../../../shared/codex/portrait';
import { Panel } from '../panels/panel';
import { Table } from '../table';
import { without } from '../table-state';
import { Tools } from '../tools';
import { Combat } from './combat';
import { EndCombat } from './end-combat';

/** Where the DM begins a combat, adds somebody to it, and decides how much of the health the players see. */
@Component({
  selector: 'app-combat-panel',
  imports: [Panel, Portrait, EndCombat],
  template: `
    <app-panel title="Combate">
      @if (others().length) {
        <fieldset class="who">
          <legend>{{ combat.on() ? 'Quién se une' : 'Quién combate' }}</legend>
          @for (token of others(); track token.id) {
            <label class="check">
              <input
                #box
                type="checkbox"
                [checked]="picked().has(token.id)"
                (change)="pick(token, box.checked)"
              />
              <app-portrait [of]="token.creature" />
              <span class="name">
                {{ token.creature.name }}
                @if (token.hidden) {
                  <small>oculta</small>
                }
              </span>
            </label>
          }
        </fieldset>
        <button type="button" [disabled]="!picked().size" (click)="join()">
          {{ combat.on() ? 'Que se unan' : 'Tirar iniciativa' }}
        </button>
      } @else if (combat.on()) {
        <p>Están todos en el combate.</p>
      } @else {
        <p>Pon antes alguna ficha en el mapa.</p>
      }
      @if (hidden().length; as many) {
        <button type="button" class="quiet" (click)="reveal()">
          {{
            many === 1 ? 'Que se vea la que está oculta' : 'Que se vean las ' + many + ' ocultas'
          }}
        </button>
      }
      <button type="button" class="quiet" (click)="tools.toggle('several')">
        Daño a varios a la vez
      </button>
      @if (combat.on()) {
        <app-end-combat>Terminar el combate</app-end-combat>
      }
      <fieldset class="shown">
        <legend>Qué ven los jugadores de la vida</legend>
        @let rules = table.healthShown();
        <label for="enemies-health">Enemigos</label>
        <select #enemies id="enemies-health" (change)="show({ enemies: asShown(enemies.value) })">
          @for (each of shown; track each.is) {
            <option [value]="each.is" [selected]="each.is === rules?.enemies">
              {{ each.name }}
            </option>
          }
        </select>
        <label for="companions-health">Compañeros</label>
        <select
          #companions
          id="companions-health"
          (change)="show({ companions: asShown(companions.value) })"
        >
          @for (each of shown; track each.is) {
            <option [value]="each.is" [selected]="each.is === rules?.companions">
              {{ each.name }}
            </option>
          }
        </select>
      </fieldset>
    </app-panel>
  `,
  styles: `
    fieldset {
      display: grid;
      gap: 0.1rem;
      margin: 0;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0;
      margin-bottom: 0.2rem;
      font-weight: 700;
    }

    // What comes after it is always seen, however many they are.
    .who {
      max-height: max(11rem, calc(100dvh - var(--top) - var(--bottom) - 23rem));
      overflow: auto;
    }

    .check {
      min-height: 2.75rem;
      font-weight: 500;
    }

    app-portrait {
      flex: none;
      width: 2.1rem;
      border-width: 2px;
    }

    .name {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    small {
      color: var(--soft);
      font-size: 0.95rem;
    }

    .quiet {
      align-self: start;
    }

    .shown {
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 0.35rem 0.7rem;
      padding-top: 0.6rem;
      border-top: 1.5px solid var(--gold);

      legend {
        float: left;
        grid-column: 1 / -1;
      }

      select {
        min-height: 2.5rem;
        font-size: 1.1rem;
      }
    }
  `,
})
export class CombatPanel {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly combat = inject(Combat);
  private readonly creatures = inject(Creatures);
  protected readonly shown = SHOWN;
  protected readonly asShown = (value: string) => value as HealthShown;

  protected readonly others = computed(() =>
    [...this.table.tokens().values()]
      .filter(({ id }) => !this.combat.has(id))
      .sort((a, b) => a.creature.name.localeCompare(b.creature.name, 'es', { numeric: true })),
  );
  /** To begin, everybody who is still standing. Later, only whoever the DM says. */
  protected readonly picked = linkedSignal<boolean, ReadonlyMap<string, true>>({
    source: this.combat.on,
    computation: (on) =>
      new Map(
        on
          ? []
          : [...this.table.tokens().values()]
              .filter(({ creature }) => !creature.fallen)
              .map(({ id }) => [id, true]),
      ),
  });

  protected readonly hidden = computed(() =>
    [...this.table.tokens().values()].filter(({ hidden }) => hidden),
  );

  protected reveal(): void {
    this.hidden().forEach(({ id }) => void this.creatures.hide(id, false));
  }

  protected pick({ id }: TokenView, yes: boolean): void {
    this.picked.update((all) => (yes ? new Map(all).set(id, true) : without(all, [id])));
  }

  protected async join(): Promise<void> {
    const tokens = this.others().filter(({ id }) => this.picked().has(id));
    if (await this.combat.join(tokens.map(({ id }) => id))) {
      this.picked.set(new Map());
      this.tools.close();
    }
  }

  protected show(change: { enemies?: HealthShown; companions?: HealthShown }): void {
    void this.table.showHealth({ ...this.table.healthShown()!, ...change });
  }
}
