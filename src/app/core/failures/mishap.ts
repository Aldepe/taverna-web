import { Component, inject } from '@angular/core';
import { Wax } from '../../shared/codex/wax';
import { Failures } from './failures';

/** Something has failed in this page. It may go on working, and the code is for telling somebody. */
@Component({
  selector: 'app-mishap',
  imports: [Wax],
  template: `
    @if (failures.unread(); as code) {
      <div class="mishap" role="alert">
        <app-wax sign="bad" />
        <div>
          <p><strong>Algo ha fallado en esta página.</strong></p>
          <p>
            Si algo no responde, vuelve a cargarla. Ya está apuntado con el código
            <b class="code">{{ code }}</b>.
          </p>
        </div>
        <button type="button" class="quiet" (click)="failures.read()">Cerrar</button>
      </div>
    }
  `,
  styleUrl: './mishap.scss',
})
export class Mishap {
  protected readonly failures = inject(Failures);
}
