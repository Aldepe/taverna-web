import { inject, Injectable } from '@angular/core';
import { Api } from '../../core/api/api';
import {
  checkEmailLink,
  createAccount,
  requestAccount,
  requestPasswordReset,
  resetPassword,
} from '../../core/api/functions';
import { CreateAccountRequest, EmailLinkResponse } from '../../core/api/models';
import { Session } from '../../core/session/session';

/** What can be asked for without having signed in. The links arrive by email. */
@Injectable({ providedIn: 'root' })
export class Access {
  private readonly api = inject(Api);
  private readonly session = inject(Session);

  /** When Taverna does not send messages, it gives here the secret that would have been in the link. */
  async askForAccount(email: string, invitation?: string): Promise<string | undefined> {
    const { secret } = await this.api.invoke(requestAccount, { body: { email, invitation } });
    return secret;
  }

  askForReset(email: string): Promise<void> {
    return this.api.invoke(requestPasswordReset, { body: { email } });
  }

  /** Whose link it is, if it is still good. */
  readLink(secret: string): Promise<EmailLinkResponse> {
    return this.api.invoke(checkEmailLink, { body: { secret } });
  }

  async openAccount(account: CreateAccountRequest): Promise<void> {
    this.session.signedInAs(await this.api.invoke(createAccount, { body: account }));
  }

  async resetPassword(secret: string, password: string): Promise<void> {
    await this.api.invoke(resetPassword, { body: { secret, password } });
    this.session.forget();
  }
}
