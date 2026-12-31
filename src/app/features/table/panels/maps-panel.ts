import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { explain } from '../../../core/problems/problems';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { smallAddress } from '../../../shared/images/address';
import { Maps } from '../maps';
import { Table } from '../table';
import { NewMap } from './new-map';
import { Panel } from './panel';

/** The maps of the campaign. The DM can look at one without taking the players there. */
@Component({
  selector: 'app-maps-panel',
  imports: [Panel, Dialog, Confirmation, NewMap],
  template: `
    <app-panel title="Mapas">
      @if (maps.all.value(); as all) {
        <ul>
          @for (map of all; track map.id) {
            <li [class.open]="map.id === open()?.id">
              <button
                type="button"
                class="map"
                [attr.aria-current]="map.id === open()?.id ? true : null"
                (click)="table.open(map.id)"
              >
                <img [src]="small(map.image)" alt="" loading="lazy" />
                <span class="name">{{ map.name }}</span>
                @if (map.id === table.onTable()) {
                  <span class="here">En la mesa</span>
                }
              </button>
            </li>
          } @empty {
            <li>Todavía no hay ninguno.</li>
          }
        </ul>
      }
      @if (open(); as map) {
        <div class="chosen">
          <label for="map-name">Nombre</label>
          <input
            #name
            id="map-name"
            class="plain"
            maxlength="80"
            [value]="map.name"
            (change)="rename(name.value.trim()); name.value = map.name"
          />
          <div class="actions">
            @if (map.id === table.onTable()) {
              <button type="button" class="quiet" (click)="show()">Quitarlo de la mesa</button>
            } @else {
              <button type="button" class="quiet" (click)="show(map.id)">Ponerlo en la mesa</button>
            }
            <button type="button" class="quiet danger" (click)="removal.open()">Borrar…</button>
          </div>
        </div>
      }
      @if (problem()) {
        <p role="alert">{{ problem() }}</p>
      }
      <button type="button" (click)="addition.open()">Subir un mapa</button>
    </app-panel>

    <app-dialog #addition title="Un mapa nuevo">
      <ng-template>
        <app-new-map (done)="addition.close()" />
      </ng-template>
    </app-dialog>

    <app-dialog #removal title="¿Borrar el mapa?">
      <ng-template>
        <app-confirmation action="Borrarlo" [confirm]="delete" (cancelled)="removal.close()">
          <strong>{{ open()?.name }}</strong> desaparece con sus fichas y sus dibujos. Se queda 30
          días en la papelera de la campaña.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    @use '../small' as *;

    ul {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .map {
      display: grid;
      grid-template-columns: 5.6rem 1fr;
      align-items: center;
      gap: 0 0.7rem;
      width: 100%;
      min-height: 0;
      padding: 0.25rem;
      border: 2px solid transparent;
      outline: 0;
      color: var(--ink);
      background: none;
      font-size: 1.1rem;
      line-height: 1.2;
      text-align: left;
      text-shadow: none;

      &::after {
        display: none;
      }

      &:hover {
        border-color: var(--gold);
      }

      &:focus-visible {
        outline: 3px solid var(--red);
        outline-offset: 0;
      }
    }

    .open .map {
      border-color: var(--red);
    }

    img {
      grid-row: span 2;
      display: block;
      width: 5.6rem;
      height: 3.6rem;
      border: 2px solid var(--outline);
      background: #cdb98a;
      object-fit: cover;
    }

    .name {
      overflow-wrap: anywhere;
    }

    .here {
      grid-column: 2;
      color: var(--red);
      font-size: 1rem;
    }

    .chosen {
      display: grid;
      padding-top: 0.7rem;
      border-top: 1.5px solid var(--gold);
    }

    label {
      font-weight: 700;
    }

    .actions {
      justify-content: space-between;
      gap: 0 1rem;
    }

    @include small {
      ul {
        display: flex;
        flex: none;
        overflow: auto hidden;
      }

      li {
        flex: 0 0 7.5rem;
      }

      .map {
        grid-template-columns: 1fr;
        align-content: start;
        height: 100%;
      }

      img {
        width: 100%;
      }

      .here {
        grid-column: 1;
      }
    }
  `,
})
export class MapsPanel {
  protected readonly table = inject(Table);
  protected readonly maps = inject(Maps);
  protected readonly small = smallAddress;
  protected readonly open = this.table.map;
  private readonly removal = viewChild.required<Dialog>('removal');
  private readonly failure = signal<unknown>(undefined);
  protected readonly problem = computed(() => {
    const problem = this.maps.all.error() ?? this.failure();
    return problem ? explain(problem) : '';
  });

  constructor() {
    // What went wrong with a map has nothing to do with the next one.
    effect(() => {
      this.open();
      this.failure.set(undefined);
    });
  }

  protected show(map?: string): Promise<void> {
    return this.try(() => this.maps.show(map));
  }

  protected rename(name: string): Promise<void> {
    const map = this.open()!;
    return name === map.name ? Promise.resolve() : this.try(() => this.maps.edit(name, map.grid));
  }

  protected readonly delete = async (): Promise<void> => {
    await this.maps.delete(this.open()!.id);
    this.removal().close();
  };

  private async try(work: () => Promise<void>): Promise<void> {
    this.failure.set(undefined);
    try {
      await work();
    } catch (problem) {
      this.failure.set(problem);
    }
  }
}
