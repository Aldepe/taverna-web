import { Component, output } from '@angular/core';

/** Two people have changed the same thing. Nobody loses what they have written without saying so. */
@Component({
  selector: 'app-clash',
  template: `
    <p><ng-content /></p>
    <div class="actions">
      <button type="button" class="quiet" (click)="mine.emit()">Dejar lo mío</button>
      <button type="button" class="quiet" (click)="theirs.emit()">Ver lo que hay ahora</button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin: 0.4rem 0;
      padding: 0.4rem 0.9rem;
      border-left: 4px solid var(--red);
      background: var(--field);
      color: var(--ink);
      font: 600 1.1rem/1.3 var(--text-font);
    }
  `,
  host: { role: 'alert' },
})
export class Clash {
  readonly mine = output();
  readonly theirs = output();
}
