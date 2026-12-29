import { Component, output } from '@angular/core';

/** The message is on its way, and this is what to do if it does not arrive. */
@Component({
  selector: 'app-look-at-your-mail',
  host: { class: 'flow' },
  template: `
    <div class="deed" role="status">
      <h2>Mira tu correo</h2>
      <p><ng-content /></p>
      <p class="small">Funciona una sola vez y durante una hora.</p>
    </div>
    <p>
      ¿No llega? Mira en el correo no deseado o
      <button type="button" class="quiet" (click)="again.emit()">pide otro</button>
    </p>
  `,
  styles: `
    .small {
      color: var(--soft);
    }
  `,
})
export class LookAtYourMail {
  readonly again = output();
}
