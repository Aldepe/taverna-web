import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { AskForLink } from './ask-for-link';
import { OpenAccount } from './open-account';

/** First somebody asks for a link, and the link brings them back here with a secret after the #. */
@Component({
  selector: 'app-new-account-page',
  imports: [AskForLink, OpenAccount],
  template: `
    @if (link(); as link) {
      <app-open-account [secret]="link.secret" [invitation]="link.invitation" />
    } @else {
      <app-ask-for-link />
    }
  `,
})
export class NewAccountPage {
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);

  protected readonly link = computed(() => {
    const [secret, invitation] = this.fragment()?.split('.') ?? [];
    return secret ? { secret, invitation } : undefined;
  });
}
