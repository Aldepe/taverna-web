import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { arrival } from '../../core/session/arrival';
import { Session } from '../../core/session/session';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

@Component({
  selector: 'app-sign-in-page',
  imports: [FormRoot, FormField, RouterLink, TextField, FormProblem],
  host: { class: 'flow' },
  templateUrl: './sign-in-page.html',
})
export class SignInPage {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly arrival = arrival();

  protected readonly form = sendingForm(
    signal({ email: '', password: '' }),
    (path) => {
      required(path.email, { message: 'Escribe tu correo.' });
      required(path.password, { message: 'Escribe tu contraseña.' });
    },
    async ({ email, password }) => {
      await this.session.signIn(email, password);
      await this.router.navigateByUrl(this.arrival.returnTo ?? '/campanas', {
        replaceUrl: true,
        state: { justSignedIn: true },
      });
    },
  );
}
