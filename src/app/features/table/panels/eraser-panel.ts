import { Component, inject, viewChild } from '@angular/core';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { Table } from '../table';
import { Panel } from './panel';

@Component({
  selector: 'app-eraser-panel',
  imports: [Panel, Dialog, Confirmation],
  template: `
    <app-panel title="Borrar">
      <p>
        Toca un dibujo, o pasa por encima de varios.
        @if (!table.dm()) {
          Solo se borran los tuyos.
        }
      </p>
      <button type="button" class="quiet danger" (click)="everything.open()">
        {{ table.dm() ? 'Borrar todos los dibujos…' : 'Borrar todos los tuyos…' }}
      </button>
    </app-panel>

    <app-dialog #everything title="¿Borrar los dibujos?">
      <ng-template>
        <app-confirmation action="Borrarlos" [confirm]="erase" (cancelled)="everything.close()">
          {{
            table.dm()
              ? 'Desaparecen todos los de este mapa, también los de los jugadores.'
              : 'Desaparecen todos los que has hecho en este mapa.'
          }}
          No se puede deshacer.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    button {
      justify-self: start;
      align-self: start;
    }
  `,
})
export class EraserPanel {
  protected readonly table = inject(Table);
  private readonly dialog = viewChild.required(Dialog);

  protected readonly erase = async (): Promise<void> => {
    await this.table.eraseEverything();
    this.dialog().close();
  };
}
