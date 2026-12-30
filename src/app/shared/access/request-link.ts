import { Component, inject, input, signal } from '@angular/core';
import { email, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { WORDS } from '../../core/problems/problems';
import { Session } from '../../core/session/session';
import { FormProblem } from '../forms/form-problem';
import { sendingForm } from '../forms/sending-form';
import { TextField } from '../forms/text-field';
import { Access } from './access';
import { LookAtYourMail } from './look-at-your-mail';

/** Asks for the message that opens a new account. If there are no messages, the account is opened right now. */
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
        <button type="submit" [disabled]="form().submitting()">
          {{ sendsMail() ? 'Enviarme el enlace' : 'Seguir' }}
        </button>
      </form>
    }
  `,
})
export class RequestLink {
  readonly invitation = input<string>();

  private readonly access = inject(Access);
  private readonly router = inject(Router);
  protected readonly sendsMail = inject(Session).sendsMail;
  protected readonly sentTo = signal('');

  protected readonly form = sendingForm(
    signal({ email: '' }),
    (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      email(path.email, { message: WORDS.EMAIL_NOT_VALID });
    },
    async ({ email }) => {
      const secret = await this.access.askForAccount(email, this.invitation());
      if (secret) {
        const fragment = [secret, this.invitation()].filter(Boolean).join('.');
        await this.router.navigate(['/cuenta-nueva'], { fragment });
      } else {
        this.sentTo.set(email);
      }
    },
    (form) => ({ EMAIL_NOT_VALID: form.email, EMAIL_TAKEN: form.email }),
  );
}
