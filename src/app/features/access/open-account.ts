import { Component, inject, input, resource, signal } from '@angular/core';
import { FormField, FormRoot, readonly, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { explain } from '../../core/problems/problems';
import { Access } from '../../shared/access/access';
import { NEW_PASSWORD_HINT, newPassword } from '../../shared/access/new-password';
import { FormProblem } from '../../shared/forms/form-problem';
import { sendingForm } from '../../shared/forms/sending-form';
import { TextField } from '../../shared/forms/text-field';

/** The link is good, so now the account gets a name and a password. */
@Component({
  selector: 'app-open-account',
  imports: [FormRoot, FormField, RouterLink, TextField, FormProblem],
  host: { class: 'flow' },
  templateUrl: './open-account.html',
})
export class OpenAccount {
  readonly secret = input.required<string>();
  readonly invitation = input<string>();

  private readonly access = inject(Access);
  private readonly router = inject(Router);

  protected readonly hint = NEW_PASSWORD_HINT;
  protected readonly explain = explain;

  protected readonly link = resource({
    params: () => this.secret(),
    loader: async ({ params: secret }) => {
      const link = await this.access.readLink(secret);
      this.form.email().value.set(link.email);
      return link;
    },
  });

  protected readonly form = sendingForm(
    signal({ email: '', name: '', password: '' }),
    (path) => {
      readonly(path.email);
      required(path.name, { message: 'Escribe cómo quieres que te llamen.' });
      newPassword(path.password);
    },
    async ({ name, password }) => {
      const invitation = this.invitation();
      await this.access.openAccount({ secret: this.secret(), invitation, name, password });
      // The link is used up, so going back must not lead here.
      await this.router.navigateByUrl(invitation ? `/unirse#${invitation}` : '/campanas', {
        replaceUrl: true,
        state: { justSignedIn: true },
      });
    },
    (form) => ({
      NAME_NOT_VALID: form.name,
      PASSWORD_TOO_SHORT: form.password,
      PASSWORD_TOO_LONG: form.password,
      PASSWORD_TOO_EASY: form.password,
    }),
  );
}
