import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { Session } from '../../core/session/session';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';
import { OwnAccount } from './own-account';

@Component({
  selector: 'app-name-form',
  imports: [FormRoot, FormField, TextField, FormProblem],
  template: `
    <form [formRoot]="form">
      <h2>Tu nombre</h2>
      <app-text-field
        label="Cómo te llaman en la mesa"
        autocomplete="nickname"
        [formField]="form.name"
      />
      <app-form-problem [of]="form" />
      <div class="actions">
        <button type="submit" [disabled]="form().submitting()">Guardar el nombre</button>
        <span role="status">{{ saved() ? 'Guardado.' : '' }}</span>
      </div>
    </form>
  `,
})
export class NameForm {
  private readonly account = inject(OwnAccount);
  protected readonly saved = signal(false);

  protected readonly form = sendingForm(
    signal({ name: inject(Session).account()?.name ?? '' }),
    (path) => {
      required(path.name, { message: 'Escribe cómo quieres que te llamen.' });
      maxLength(path.name, 40, { message: 'Puede tener hasta 40 caracteres.' });
    },
    async ({ name }) => {
      this.saved.set(false);
      await this.account.rename(name);
      this.saved.set(true);
    },
    (form) => ({ NAME_NOT_VALID: form.name }),
  );
}
