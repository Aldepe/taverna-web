import { Component, input, linkedSignal, output } from '@angular/core';
import { FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { WORDS } from '../../core/problems/problems';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

/** What somebody writes about a campaign, both when it begins and later. */
export interface CampaignText {
  name: string;
  description: string;
}

@Component({
  selector: 'app-campaign-form',
  imports: [FormRoot, FormField, TextField, FormProblem],
  template: `
    <form [formRoot]="form">
      <app-text-field label="Nombre" [formField]="form.name" />
      <app-text-field
        label="De qué va"
        hint="Lo leerán quienes jueguen. Puedes dejarlo para luego."
        [lines]="5"
        [formField]="form.description"
      />
      <app-form-problem [of]="form" />
      <div class="actions">
        <button type="submit" [disabled]="form().submitting()">{{ action() }}</button>
        <button type="button" class="quiet" (click)="cancelled.emit()">Cancelar</button>
      </div>
    </form>
  `,
})
export class CampaignForm {
  readonly text = input<CampaignText>({ name: '', description: '' });
  readonly action = input.required<string>();
  readonly save = input.required<(text: CampaignText) => Promise<void>>();
  readonly cancelled = output();

  protected readonly form = sendingForm(
    linkedSignal(() => ({ name: this.text().name, description: this.text().description })),
    (path) => {
      required(path.name, { message: 'Ponle un nombre.' });
      maxLength(path.name, 80, { message: 'Puede tener hasta 80 caracteres.' });
      maxLength(path.description, 2000, { message: WORDS.DESCRIPTION_TOO_LONG });
    },

    (text) => this.save()(text),
    (form) => ({ NAME_NOT_VALID: form.name, DESCRIPTION_TOO_LONG: form.description }),
  );
}
