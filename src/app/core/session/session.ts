import { computed, inject, Injectable, signal } from '@angular/core';
import { Api } from '../api/api';
import { getSession, signIn, signOut } from '../api/functions';
import { AccountResponse, SessionResponse } from '../api/models';

/** Who is using this browser. The server decides it, and here it is only remembered to show it. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly answer = signal<SessionResponse | undefined>(undefined);

  readonly account = computed(() => this.answer()?.account);

  /** The version that this page came with. */
  private readonly version = signal<string | undefined>(undefined);

  /** Taverna has been updated since then, and this page may not understand the new one. */
  readonly isOld = computed(() => {
    const now = this.answer()?.version;
    return !!now && !!this.version() && now !== this.version();
  });

  /** In a new Taverna nobody has an account yet, and the first one needs no invitation. */
  readonly firstAccount = computed(() => !!this.answer()?.firstAccount);

  /** Without messages, an invitation is enough to open an account, and nobody recovers a password alone. */
  readonly sendsMail = computed(() => this.answer()?.sendsMail ?? true);

  /** Asks the server the first time, which also brings the cookie that protects the forms. */
  async known(): Promise<SessionResponse> {
    const known = this.answer() ?? (await this.api.invoke(getSession));
    this.hear(known);
    return known;
  }

  /** Asks again, for the pages that stay open for hours. */
  async isStillOpen(): Promise<boolean> {
    this.hear(await this.api.invoke(getSession));
    return !!this.account();
  }

  private hear(answer: SessionResponse): void {
    this.version.update((first) => first ?? answer.version);
    this.answer.set(answer);
  }

  async signIn(email: string, password: string): Promise<void> {
    this.signedInAs(await this.api.invoke(signIn, { body: { email, password } }));
  }

  signedInAs(account: AccountResponse): void {
    this.answer.set({
      account,
      firstAccount: false,
      sendsMail: this.sendsMail(),
      version: this.version() ?? '',
    });
  }

  async signOut(): Promise<void> {
    await this.api.invoke(signOut);
    this.forget();
  }

  /** The session has ended somewhere else, so the next one who needs it has to ask again. */
  forget(): void {
    this.answer.set(undefined);
  }
}
