import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { AskForReset } from './ask-for-reset';
import { ChoosePassword } from './choose-password';

/** For whoever has lost the password. The link of the message comes back here with a secret after the #. */
@Component({
  selector: 'app-password-page',
  imports: [AskForReset, ChoosePassword],
  template: `
    @if (secret(); as secret) {
      <app-choose-password [secret]="secret" />
    } @else {
      <app-ask-for-reset />
    }
  `,
})
export class PasswordPage {
  protected readonly secret = toSignal(inject(ActivatedRoute).fragment);
}
