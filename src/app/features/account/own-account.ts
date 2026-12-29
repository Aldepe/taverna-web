import { inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import {
  changeName,
  changePassword,
  closeOtherSessions,
  closeSession,
  deleteAccount,
  listSessions,
} from '../../core/api/functions';
import { PasswordRequest } from '../../core/api/models';
import { Session } from '../../core/session/session';

/** What people can do with their account, and where they have signed in. It lasts as long as the page. */
@Injectable()
export class OwnAccount {
  private readonly api = inject(Api);
  private readonly session = inject(Session);

  readonly sessions = resource({ loader: () => this.api.invoke(listSessions) });

  async rename(name: string): Promise<void> {
    this.session.signedInAs(await this.api.invoke(changeName, { body: { name } }));
  }

  async changePassword(passwords: PasswordRequest): Promise<void> {
    await this.api.invoke(changePassword, { body: passwords });
    // It also closes the other sessions.
    this.sessions.reload();
  }

  closeSession(id: string): Promise<void> {
    return this.andLookAgain(this.api.invoke(closeSession, { id }));
  }

  closeOtherSessions(): Promise<void> {
    return this.andLookAgain(this.api.invoke(closeOtherSessions));
  }

  async delete(password: string): Promise<void> {
    await this.api.invoke(deleteAccount, { body: { password } });
    this.session.forget();
  }

  /** Also when it fails, because then the list on the page is probably old. */
  private andLookAgain(change: Promise<void>): Promise<void> {
    return change.finally(() => this.sessions.reload());
  }
}
