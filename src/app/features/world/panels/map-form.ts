import { Component, computed, inject, linkedSignal, output, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { WorldMap } from '../../../core/atlas/atlas';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { FormProblem } from '../../../shared/forms/form-problem';
import { sendingForm } from '../../../shared/forms/sending-form';
import { TextField } from '../../../shared/forms/text-field';
import { World } from '../world';
import { Slip } from './slip';

/** What only the DM decides about the map that is open: how it is called, how big it is, and who sees it. */
@Component({
  selector: 'app-map-form',
  imports: [Confirmation, FormField, FormProblem, FormRoot, Slip, TextField],
  template: `
    <app-slip title="Este mapa">
      <div class="shown" [class.yes]="map().shown">
        <p>{{ map().shown ? 'Los jugadores ven este mapa.' : 'Este mapa solo lo ves tú.' }}</p>
        <button type="button" [disabled]="busy()" (click)="show()">
          {{ map().shown ? 'Dejar de enseñarlo' : 'Enseñarlo a los jugadores' }}
        </button>
      </div>
      @if (asking()) {
        <app-confirmation
          action="Borrar el mapa"
          [confirm]="remove"
          (cancelled)="asking.set(false)"
        >
          Se borran la imagen, las rutas y la niebla. Los lugares siguen teniendo su página en la
          campaña.
        </app-confirmation>
      }
      <form [formRoot]="form">
        <app-text-field label="Nombre" [formField]="form.name" />
        <label for="map-kilometres">Kilómetros de lado a lado</label>
        <input
          #far
          id="map-kilometres"
          class="plain"
          type="number"
          inputmode="decimal"
          min="0"
          max="100000"
          step="any"
          placeholder="Por ejemplo, 120"
          [value]="kilometres() ?? ''"
          (input)="kilometres.set(far.valueAsNumber || undefined)"
        />
        <label for="map-place">Es el mapa de</label>
        <select #of id="map-place" (change)="place.set(of.value || undefined)">
          <option value="" [selected]="!place()">El mundo, o una región</option>
          @for (each of places(); track each.id) {
            <option [value]="each.id" [selected]="each.id === place()">{{ each.title }}</option>
          }
        </select>
        <app-form-problem [of]="form" />
        <div class="actions">
          <button type="submit" [disabled]="form().submitting()">Guardar</button>
          <button type="button" class="quiet" (click)="asking.set(true)">Borrar el mapa</button>
        </div>
      </form>
      @if (map().banner) {
        <button type="button" class="quiet" (click)="stop()">Quitar el estandarte del grupo</button>
      }
    </app-slip>
  `,
  styles: `
    form {
      display: grid;
      gap: 0.5rem;
    }

    label {
      font-weight: 700;
    }

    .shown {
      display: grid;
      gap: 0.5rem;
      padding: 0.7rem 0.8rem 0.9rem;
      border-left: 4px solid var(--red);
      background: color-mix(in srgb, var(--red) 8%, transparent);
      font-weight: 700;

      &.yes {
        border-color: var(--green);
        background: color-mix(in srgb, var(--green) 10%, transparent);
      }
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      margin-top: 0.4rem;
    }

    .quiet {
      justify-self: start;
    }
  `,
})
export class MapForm {
  protected readonly world = inject(World);
  readonly removed = output();
  protected readonly map = computed(() => this.world.map()!);
  protected readonly busy = signal(false);
  protected readonly asking = signal(false);
  protected readonly place = linkedSignal(() => this.map().place);
  protected readonly kilometres = linkedSignal(() => this.map().kilometres);

  /** A map cannot be the one of a place that already has another. */
  protected readonly places = computed(() => {
    const others = new Set(
      this.world.atlas
        .maps()
        .filter(({ id }) => id !== this.map().id)
        .map(({ place }) => place),
    );
    return this.world.story
      .covers()
      .filter(({ id, kind }) => kind === 'PLACE' && !others.has(id))
      .sort((a, b) => a.title.localeCompare(b.title, 'es'));
  });

  private readonly model = linkedSignal<WorldMap, { name: string }>({
    source: this.map,
    computation: ({ name }) => ({ name }),
  });
  protected readonly form = sendingForm(
    this.model,
    (path) => {
      required(path.name, { message: 'Ponle un nombre.' });
      maxLength(path.name, 80, { message: 'Puede tener hasta 80 letras.' });
    },
    async ({ name }) => {
      await this.world.atlas.edit(this.map().id, {
        ...{ name: name.trim(), place: this.place(), kilometres: this.kilometres() },
      });
      this.world.close();
    },
  );

  protected async show(): Promise<void> {
    const { id, shown } = this.map();
    this.busy.set(true);
    await this.world.try(this.world.atlas.edit(id, { shown: !shown }));
    this.busy.set(false);
  }

  protected stop(): void {
    void this.world.try(this.world.atlas.stop());
  }

  protected readonly remove = async () => {
    await this.world.atlas.delete(this.map().id);
    this.world.close();
    this.removed.emit();
  };
}
