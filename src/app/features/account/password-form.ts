import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, required } from '@angular/forms/signals';
import { Api } from '../../core/api/api';
import { changePassword } from '../../core/api/functions';
import { NEW_PASSWORD_HINT, newPassword } from '../../shared/access/new-password';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

@Component({
  selector: 'app-password-form',
  imports: [FormRoot, FormField, TextField, FormProblem],
  template: `
    <form [formRoot]="form">
      <h2>Contraseña</h2>
      <app-text-field
        label="La de ahora"
        type="password"
        autocomplete="current-password"
        [formField]="form.currentPassword"
      />
      <app-text-field
        label="La nueva"
        type="password"
        autocomplete="new-password"
        [hint]="hint"
        [formField]="form.newPassword"
      />
      <app-form-problem [of]="form" />
      <div class="actions">
        <button type="submit" [disabled]="form().submitting()">Cambiar la contraseña</button>
        <span role="status">
          {{ saved() ? 'Cambiada. Los demás dispositivos tendrán que entrar otra vez.' : '' }}
        </span>
      </div>
    </form>
  `,
})
export class PasswordForm {
  private readonly api = inject(Api);
  protected readonly hint = NEW_PASSWORD_HINT;
  protected readonly saved = signal(false);

  protected readonly form = sendingForm(
    signal({ currentPassword: '', newPassword: '' }),
    (path) => {
      required(path.currentPassword, { message: 'Escribe la contraseña que tienes ahora.' });
      newPassword(path.newPassword);
    },

    async (body) => {
      this.saved.set(false);
      await this.api.invoke(changePassword, { body });
      this.form().reset({ currentPassword: '', newPassword: '' });
      this.saved.set(true);
    },
    (form) => ({
      WRONG_PASSWORD: form.currentPassword,
      PASSWORD_TOO_SHORT: form.newPassword,
      PASSWORD_TOO_LONG: form.newPassword,
      PASSWORD_TOO_EASY: form.newPassword,
    }),
  );
}
