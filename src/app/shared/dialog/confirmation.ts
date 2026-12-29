import { Component, input, output, signal } from '@angular/core';
import { FormField, FormRoot, validate } from '@angular/forms/signals';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

/** The question before something that cannot be undone. The worst ones also ask to write a name. */
@Component({
  selector: 'app-confirmation',
  imports: [FormRoot, FormField, TextField, FormProblem],
  template: `
    <form [formRoot]="form">
      <p><ng-content /></p>
      @if (write(); as name) {
        <app-text-field
          [label]="'Escribe «' + name + '» para confirmarlo'"
          [formField]="form.name"
        />
      }
      <app-form-problem [of]="form" />
      <div class="actions">
        <button type="submit" [disabled]="form().submitting()">{{ action() }}</button>
        <button type="button" class="quiet" (click)="cancelled.emit()">Mejor no</button>
      </div>
    </form>
  `,
})
export class Confirmation {
  readonly action = input.required<string>();
  readonly write = input('');
  readonly confirm = input.required<() => Promise<void>>();
  readonly cancelled = output();

  protected readonly form = sendingForm(
    signal({ name: '' }),
    (path) =>
      validate(path.name, ({ value }) =>
        value().trim() === this.write().trim()
          ? undefined
          : { kind: 'different', message: 'No coincide con el nombre de la campaña.' },
      ),
    () => this.confirm()(),
  );
}
