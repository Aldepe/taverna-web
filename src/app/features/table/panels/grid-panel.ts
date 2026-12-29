import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { GridKind, GridView } from '../../../core/api/models';
import { explain } from '../../../core/problems/problems';
import { NumberField } from '../../../shared/forms/number-field';
import { Maps } from '../maps';
import { Table } from '../table';
import { Tools } from '../tools';
import { Panel } from './panel';

/** Makes the squares fit the ones of the map. It is seen at once, and the players see it when it is saved. */
@Component({
  selector: 'app-grid-panel',
  imports: [Panel, NumberField],
  template: `
    <app-panel title="Cuadrícula">
      @if (grid(); as it) {
        <button
          type="button"
          class="quiet"
          [attr.aria-pressed]="tools.marking()"
          (click)="tools.marking.set(!tools.marking())"
        >
          {{ tools.marking() ? 'Mejor no marcar' : 'Marcar 3 × 3 casillas en el mapa' }}
        </button>
        @if (tools.marking()) {
          <p class="hint">
            Arrastra sobre el mapa un cuadro que ocupe justo tres casillas por tres.
          </p>
        }
        <div class="shape">
          <label for="grid-kind">Forma</label>
          <select #kind id="grid-kind" (change)="change({ kind: asKind(kind.value) })">
            @for (each of kinds; track each.kind) {
              <option [value]="each.kind" [selected]="each.kind === it.kind">
                {{ each.name }}
              </option>
            }
          </select>
        </div>
        <app-number-field
          label="Tamaño (píxeles)"
          [least]="8"
          [most]="4096"
          [step]="0.5"
          [value]="it.size"
          (valueChange)="change({ size: $event })"
        />

        <app-number-field
          label="A la derecha"
          [value]="it.x"
          (valueChange)="change({ x: $event })"
        />
        <app-number-field
          label="Hacia abajo"
          [value]="it.y"
          (valueChange)="change({ y: $event })"
        />
        <app-number-field
          label="Pies por casilla"
          [least]="1"
          [most]="5280"
          [step]="5"
          [value]="it.feet"
          (valueChange)="change({ feet: rounded($event) })"
        />
        <label class="check">
          <input
            #lines
            type="checkbox"
            [checked]="it.visible"
            (change)="change({ visible: lines.checked })"
          />
          Dibujar las líneas
        </label>
        @if (problem()) {
          <p role="alert">{{ problem() }}</p>
        }
        <div class="actions">
          <button type="button" [disabled]="!tools.trial() || saving()" (click)="save()">
            Guardar
          </button>
          @if (tools.trial()) {
            <button type="button" class="quiet" (click)="tools.trial.set(undefined)">
              Dejarla como estaba
            </button>
          }
        </div>
      } @else {
        <p>Abre antes un mapa.</p>
      }
    </app-panel>
  `,
  styles: `
    label {
      font-weight: 700;
    }

    select {
      width: 11.5rem;
    }

    .quiet {
      align-self: start;
      text-align: left;
    }

    // Each thing with its name at the side, because they are many and the panel is not very high.
    .shape,
    app-number-field {
      --box: 8.6rem;

      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.6rem;
    }

    .hint {
      color: var(--soft);
    }
  `,
})
export class GridPanel implements OnDestroy {
  private readonly table = inject(Table);
  private readonly maps = inject(Maps);
  protected readonly tools = inject(Tools);

  protected readonly kinds: readonly { kind: GridKind; name: string }[] = [
    { kind: 'SQUARE', name: 'Cuadrados' },
    { kind: 'HEX_ROWS', name: 'Hexágonos en filas' },
    { kind: 'HEX_COLUMNS', name: 'Hexágonos en columnas' },
  ];
  protected readonly asKind = (kind: string) => kind as GridKind;
  protected readonly rounded = Math.round;

  protected readonly grid = computed(() => this.tools.trial() ?? this.table.map()?.grid);
  protected readonly saving = signal(false);
  protected readonly problem = signal('');

  /** Whoever leaves without saving does not want it. */
  ngOnDestroy(): void {
    this.tools.trial.set(undefined);
    this.tools.marking.set(false);
  }

  protected change(some: Partial<GridView>): void {
    this.tools.trial.set({ ...this.grid()!, ...some });
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.problem.set('');
    try {
      await this.maps.edit(this.table.map()!.name, this.tools.trial()!);
      this.tools.trial.set(undefined);
    } catch (problem) {
      this.problem.set(explain(problem));
    }
    this.saving.set(false);
  }
}
