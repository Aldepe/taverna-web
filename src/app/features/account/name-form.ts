import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { Api } from '../../core/api/api';
import { changeName } from '../../core/api/functions';
import { Session } from '../../core/session/session';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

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
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  protected readonly saved = signal(false);

  protected readonly form = sendingForm(
    signal({ name: this.session.account()?.name ?? '' }),
    (path) => {
      required(path.name, { message: 'Escribe cómo quieres que te llamen.' });
      maxLength(path.name, 40, { message: 'Puede tener hasta 40 caracteres.' });
    },

    async (body) => {
      this.saved.set(false);
      this.session.signedInAs(await this.api.invoke(changeName, { body }));
      this.saved.set(true);
    },
    (form) => ({ NAME_NOT_VALID: form.name }),
  );
}
