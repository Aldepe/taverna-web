import { Component, inject, input, signal } from '@angular/core';
import { email, FormField, FormRoot, required } from '@angular/forms/signals';
import { Api } from '../../core/api/api';
import { requestAccount } from '../../core/api/functions';
import { WORDS } from '../../core/problems/problems';
import { FormProblem } from '../forms/form-problem';
import { sendingForm } from '../forms/sending-form';
import { TextField } from '../forms/text-field';
import { LookAtYourMail } from './look-at-your-mail';

/** Asks for the message that opens a new account. */
@Component({
  selector: 'app-request-link',
  imports: [FormRoot, FormField, TextField, FormProblem, LookAtYourMail],
  template: `
    @if (sentTo(); as address) {
      <app-look-at-your-mail (again)="sentTo.set('')">
        Hemos escrito a <strong>{{ address }}</strong>. Abre el enlace del mensaje para poner tu
        nombre y tu contraseña.
      </app-look-at-your-mail>
    } @else {
      <form [formRoot]="form">
        <app-text-field
          label="Correo electrónico"
          type="email"
          autocomplete="email"
          [formField]="form.email"
        />
        <app-form-problem [of]="form" />
        <button type="submit" [disabled]="form().submitting()">Enviarme el enlace</button>
      </form>
    }
  `,
})
export class RequestLink {
  readonly invitation = input<string>();

  private readonly api = inject(Api);
  protected readonly sentTo = signal('');

  protected readonly form = sendingForm(
    signal({ email: '' }),
    (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      email(path.email, { message: WORDS.EMAIL_NOT_VALID });
    },

    async ({ email }) => {
      await this.api.invoke(requestAccount, { body: { email, invitation: this.invitation() } });
      this.sentTo.set(email);
    },
    (form) => ({ EMAIL_NOT_VALID: form.email }),
  );
}
