import { Component, inject, signal } from '@angular/core';
import { email, FormField, FormRoot, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api/api';
import { requestPasswordReset } from '../../core/api/functions';
import { WORDS } from '../../core/problems/problems';
import { LookAtYourMail } from '../../shared/access/look-at-your-mail';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

@Component({
  selector: 'app-ask-for-reset',
  imports: [FormRoot, FormField, RouterLink, TextField, FormProblem, LookAtYourMail],
  host: { class: 'flow' },
  template: `
    <h1>Recuperar la contraseña</h1>
    @if (sentTo(); as address) {
      <!-- The server does not say whether the account exists, so neither do we. -->
      <app-look-at-your-mail (again)="sentTo.set('')">
        Si hay una cuenta con el correo <strong>{{ address }}</strong>, le hemos mandado un enlace
        para poner otra contraseña.
      </app-look-at-your-mail>
    } @else {
      <form [formRoot]="form">
        <p>Te mandamos un enlace para poner otra.</p>
        <app-text-field
          label="Correo electrónico"
          type="email"
          autocomplete="username"
          [formField]="form.email"
        />
        <app-form-problem [of]="form" />
        <button type="submit" [disabled]="form().submitting()">Enviarme el enlace</button>
      </form>
    }
    <div class="after"><a routerLink="/entrar">Volver a la entrada</a></div>
  `,
})
export class AskForReset {
  private readonly api = inject(Api);
  protected readonly sentTo = signal('');

  protected readonly form = sendingForm(
    signal({ email: '' }),
    (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      email(path.email, { message: WORDS.EMAIL_NOT_VALID });
    },

    async (body) => {
      await this.api.invoke(requestPasswordReset, { body });
      this.sentTo.set(body.email);
    },
    (form) => ({ EMAIL_NOT_VALID: form.email }),
  );
}
