import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { Api } from '../../core/api/api';
import { deleteAccount } from '../../core/api/functions';
import { Session } from '../../core/session/session';
import { Dialog } from '../../shared/dialog/dialog';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

@Component({
  selector: 'app-delete-account',
  imports: [FormRoot, FormField, TextField, FormProblem, Dialog],
  template: `
    <h2>Borrar la cuenta</h2>
    <p>
      Sales de todas las campañas en las que juegas y desaparece todo lo tuyo. Si diriges alguna,
      bórrala antes.
    </p>
    <button type="button" class="quiet danger" (click)="question.open()">Borrar mi cuenta…</button>

    <app-dialog #question title="¿Borrar tu cuenta?">
      <ng-template>
        <form [formRoot]="form">
          <p>No se puede deshacer. Escribe tu contraseña para confirmarlo.</p>
          <app-text-field
            label="Contraseña"
            type="password"
            autocomplete="current-password"
            [formField]="form.password"
          />
          <app-form-problem [of]="form" />
          <div class="actions">
            <button type="submit" [disabled]="form().submitting()">Borrar para siempre</button>
            <button type="button" class="quiet" (click)="question.close()">Mejor no</button>
          </div>
        </form>
      </ng-template>
    </app-dialog>
  `,
})
export class DeleteAccount {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly form = sendingForm(
    signal({ password: '' }),
    (path) => required(path.password, { message: 'Escribe tu contraseña.' }),

    async (body) => {
      await this.api.invoke(deleteAccount, { body });
      this.session.forget();
      await this.router.navigateByUrl('/entrar', { replaceUrl: true });
    },
    (form) => ({ WRONG_PASSWORD: form.password }),
  );
}
