import { Component, computed, inject } from '@angular/core';
import { Surface } from '../../../core/api/models';
import { lengthOf, PACES } from '../../../core/atlas/roads';
import { World } from '../world';
import { Slip } from './slip';

/** A road: how long it is, how long it takes, and what the DM can change of it. */
@Component({
  selector: 'app-road-card',
  imports: [Slip],
  template: `
    @if (road(); as it) {
      <app-slip
        [title]="world.nameOf(it.from) + ' – ' + world.nameOf(it.to)"
        (closed)="world.road.set(undefined)"
      >
        @if (long(); as measure) {
          <p class="far">
            <strong>{{ measure.far }}</strong>
          </p>
          @if (it.surface === 'SEA') {
            <p>{{ measure.time }} en un velero.</p>
          } @else {
            <dl>
              @for (pace of paces(); track pace.name) {
                <div>
                  <dt>{{ pace.name }}</dt>
                  <dd>{{ pace.time }}</dd>
                </div>
              }
            </dl>
          }
        } @else if (world.dm()) {
          <p>
            Di en «Este mapa» cuántos kilómetros hay de lado a lado, y aquí saldrán la distancia y
            los días.
          </p>
        }
        @if (world.dm()) {
          <div class="choices" role="group" aria-label="Por dónde va">
            @for (each of surfaces; track each.surface) {
              <label>
                <input
                  type="radio"
                  name="surface"
                  [checked]="it.surface === each.surface"
                  (change)="over(each.surface)"
                />
                {{ each.name }}
              </label>
            }
          </div>
          <button type="button" class="quiet" (click)="remove()">Quitar la ruta</button>
        }
      </app-slip>
    } @else {
      <app-slip title="Rutas" (closed)="world.use('look')">
        <p>Arrastra desde un lugar hasta otro, siguiendo el camino del mapa.</p>
        <p>Toca una ruta para ver lo que se tarda, cambiarla o quitarla.</p>
      </app-slip>
    }
  `,
  styles: `
    .far {
      font-size: 1.5rem;
    }

    dl {
      display: grid;
      gap: 0.2rem;
      margin: 0;

      div {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
      }

      dd {
        margin: 0;
        font-weight: 700;
      }
    }

    .choices {
      display: flex;
      gap: 1.2rem;

      label {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        min-height: 2.2rem;
        font-weight: 700;
      }
    }

    .quiet {
      justify-self: start;
    }
  `,
})
export class RoadCard {
  protected readonly world = inject(World);
  protected readonly surfaces: readonly { surface: Surface; name: string }[] = [
    { surface: 'LAND', name: 'Por tierra' },
    { surface: 'SEA', name: 'Por mar' },
  ];
  protected readonly road = computed(() =>
    this.world.roads().find(({ id }) => id === this.world.road()),
  );
  private readonly lengths = computed(() => {
    const { line, surface } = this.road()!;
    const long = lengthOf(line);
    return surface === 'SEA' ? { land: 0, sea: long } : { land: long, sea: 0 };
  });
  protected readonly long = computed(() => this.world.measure(this.lengths()));
  protected readonly paces = computed(() =>
    [
      { name: 'A paso normal', pace: PACES.normal },
      { name: 'Deprisa', pace: PACES.fast },
      { name: 'Despacio, con sigilo', pace: PACES.slow },
    ].map(({ name, pace }) => ({
      name,
      time: this.world.measure(this.lengths(), pace)?.time ?? '',
    })),
  );

  protected over(surface: Surface): void {
    const map = this.world.map()!;
    const route = map.routes.get(this.world.road()!)!;
    void this.world.try(this.world.atlas.putRoute(map.id, { ...route, surface }));
  }

  protected remove(): void {
    const map = this.world.map()!;
    void this.world.try(this.world.atlas.deleteRoute(map.id, this.world.road()!));
    this.world.road.set(undefined);
  }
}
