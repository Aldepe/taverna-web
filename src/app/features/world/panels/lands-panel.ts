import { Component, computed, inject, signal } from '@angular/core';
import { Area, meshOver } from '../../../shared/geometry/area';
import { measuresOf } from '../scene/measures';
import { World } from '../world';
import { Slip } from './slip';

const BRUSHES = [
  { name: 'Fino', reach: 0.45 },
  { name: 'Medio', reach: 0.9 },
  { name: 'Ancho', reach: 1.8 },
];
/** How far the group sees when it travels, in squares. */
const REACHES = [
  { name: 'Nada', reach: 0 },
  { name: 'Poco', reach: 0.9 },
  { name: 'Normal', reach: 1.6 },
  { name: 'Mucho', reach: 2.8 },
];

/** Covers the lands that nobody knows, and uncovers them. */
@Component({
  selector: 'app-lands-panel',
  imports: [Slip],
  template: `
    <app-slip title="Niebla" (closed)="world.use('look')">
      @if (world.atlas.cutting() !== undefined) {
        <p role="status">Preparando la imagen… {{ percent() }} %</p>
        <progress [value]="world.atlas.cutting()"></progress>
      } @else if (!map()?.explored) {
        <p>
          Cubre las tierras que los jugadores no conocen. Tú seguirás viéndolas, y a ellos no les
          llegará ni la imagen.
        </p>
        <button type="button" [disabled]="busy()" (click)="cover(1.6)">Cubrir el mapa</button>
      } @else {
        <div class="two" role="group" aria-label="Qué hace el pincel">
          <button type="button" [attr.aria-pressed]="world.opens()" (click)="world.opens.set(true)">
            Descubrir
          </button>
          <button
            type="button"
            [attr.aria-pressed]="!world.opens()"
            (click)="world.opens.set(false)"
          >
            Tapar
          </button>
        </div>
        <fieldset>
          <legend>Pincel</legend>
          @for (each of brushes; track each.reach) {
            <label>
              <input
                type="radio"
                name="brush"
                [checked]="world.brush() === each.reach"
                (change)="world.brush.set(each.reach)"
              />
              {{ each.name }}
            </label>
          }
        </fieldset>
        <fieldset>
          <legend>Lo que ve el grupo al viajar</legend>
          @for (each of reaches; track each.reach) {
            <label>
              <input
                type="radio"
                name="reach"
                [checked]="reach() === each.reach"
                (change)="cover(each.reach)"
              />
              {{ each.name }}
            </label>
          }
        </fieldset>
        <div class="two">
          <button type="button" class="quiet" (click)="all(true)">Descubrirlo todo</button>
          <button type="button" class="quiet" (click)="all(false)">Taparlo todo</button>
        </div>
        <button type="button" class="quiet" (click)="takeAway()">Quitar la niebla</button>
      }
    </app-slip>
  `,
  styles: `
    fieldset {
      display: flex;
      flex-wrap: wrap;
      gap: 0.1rem 1rem;
      margin: 0;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0;
      font-weight: 700;
    }

    label {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      min-height: 2.2rem;
      font-weight: 600;
    }

    .two {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.6rem;
    }

    .two [aria-pressed='false'] {
      filter: saturate(0.25) brightness(0.85);
    }

    progress {
      width: 100%;
    }

    .quiet {
      justify-self: start;
    }
  `,
})
export class LandsPanel {
  protected readonly world = inject(World);
  protected readonly map = this.world.map;
  protected readonly brushes = BRUSHES;
  protected readonly reaches = REACHES;
  protected readonly busy = signal(false);
  protected readonly percent = computed(() => Math.round((this.world.atlas.cutting() ?? 0) * 100));
  /** The one of the list that is nearest to what the server has. */
  protected readonly reach = computed(() => {
    const map = this.map()!;
    const now = (map.lands?.reach ?? 0) / measuresOf(map).square;
    return REACHES.reduce((best, each) =>
      Math.abs(each.reach - now) < Math.abs(best.reach - now) ? each : best,
    ).reach;
  });

  protected async cover(reach: number): Promise<void> {
    const map = this.map()!;
    this.busy.set(true);
    await this.world.try(this.world.atlas.cover(map.id, reach * measuresOf(map).square));
    this.busy.set(false);
  }

  protected all(known: boolean): void {
    const map = this.map()!;
    void this.world.try(this.world.atlas.explore(map.id, Area.all(meshOver(map)), known));
  }

  protected takeAway(): void {
    void this.world.try(this.world.atlas.uncover(this.map()!.id));
  }
}
