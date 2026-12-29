import { Component, inject, input, resource, signal } from '@angular/core';
import { FormField, FormRoot, readonly } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../core/api/api';
import { checkEmailLink, resetPassword } from '../../core/api/functions';
import { explain } from '../../core/problems/problems';
import { Session } from '../../core/session/session';
import { NEW_PASSWORD_HINT, newPassword } from '../../shared/access/new-password';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

@Component({
  selector: 'app-choose-password',
  imports: [FormRoot, FormField, RouterLink, TextField, FormProblem],
  host: { class: 'flow' },
  template: `
    <h1>Otra contraseña</h1>
    @if (link.error(); as error) {
      <p role="alert">{{ explain(error) }}</p>
      <p><a routerLink="/contrasena">Pedir otro enlace</a></p>
    } @else if (link.hasValue()) {
      <form [formRoot]="form">
        <app-text-field
          label="Correo electrónico"
          type="email"
          autocomplete="username"
          [formField]="form.email"
        />
        <app-text-field
          label="Contraseña nueva"
          type="password"
          autocomplete="new-password"
          [hint]="hint"
          [formField]="form.password"
        />
        <p>Al cambiarla se cierra la sesión en todos los dispositivos.</p>
        <app-form-problem [of]="form" />
        <button type="submit" [disabled]="form().submitting()">Cambiar la contraseña</button>
      </form>
    }
  `,
})
export class ChoosePassword {
  readonly secret = input.required<string>();

  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected readonly hint = NEW_PASSWORD_HINT;
  protected readonly explain = explain;

  protected readonly link = resource({
    params: () => this.secret(),
    loader: async ({ params: secret }) => {
      const link = await this.api.invoke(checkEmailLink, { body: { secret } });
      this.form.email().value.set(link.email);
      return link;
    },
  });

  protected readonly form = sendingForm(
    signal({ email: '', password: '' }),
    (path) => {
      readonly(path.email);
      newPassword(path.password);
    },

    async ({ password }) => {
      await this.api.invoke(resetPassword, { body: { secret: this.secret(), password } });
      this.session.forget();
      await this.router.navigateByUrl('/entrar', {
        replaceUrl: true,
        state: { passwordChanged: true },
      });
    },
    (form) => ({
      PASSWORD_TOO_SHORT: form.password,
      PASSWORD_TOO_LONG: form.password,
      PASSWORD_TOO_EASY: form.password,
    }),
  );
}
