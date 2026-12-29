import { Component, inject, viewChild } from '@angular/core';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { Combat } from './combat';

/** The button that ends a combat, with the question before it. */
@Component({
  selector: 'app-end-combat',
  imports: [Dialog, Confirmation],
  template: `
    <button type="button" class="quiet" (click)="question.open()"><ng-content /></button>
    <app-dialog #question title="¿Terminar el combate?">
      <ng-template>
        <app-confirmation action="Terminarlo" [confirm]="end" (cancelled)="question.close()">
          Se quita el orden, y acaban los estados que duraban unos asaltos. La vida de cada uno se
          queda como está.
        </app-confirmation>
      </ng-template>
    </app-dialog>
  `,
  styles: `
    .quiet {
      color: var(--button, var(--red));
      font-size: inherit;
    }
  `,
})
export class EndCombat {
  private readonly combat = inject(Combat);
  private readonly question = viewChild.required<Dialog>('question');

  protected readonly end = async (): Promise<void> => {
    if (await this.combat.end()) {
      this.question().close();
    }
  };
}
