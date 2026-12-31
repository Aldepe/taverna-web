import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Api } from '../api/api';
import { listTroubles } from '../api/functions';
import { TroubleResponse } from '../api/models';
import { Session } from '../session/session';

export type Trouble = TroubleResponse['kind'];

const EVERY = 5 * 60_000;

/** Whether something needs whoever looks after Taverna. The others never know, and it is never asked for them. */
@Injectable({ providedIn: 'root' })
export class Troubles {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly found = signal<readonly Trouble[] | undefined>(undefined);

  readonly isKeeper = computed(() => !!this.session.account()?.keeper);
  /** Nothing until it is known. */
  readonly now = this.found.asReadonly();

  constructor() {
    effect((clean) => {
      if (this.isKeeper()) {
        void this.look();
        const clock = setInterval(() => void this.look(), EVERY);
        clean(() => clearInterval(clock));
      } else {
        this.found.set(undefined);
      }
    });
  }

  async look(): Promise<void> {
    if (!this.isKeeper() || globalThis.document.hidden) {
      return;
    }
    try {
      this.found.set((await this.api.invoke(listTroubles)).map(({ kind }) => kind));
    } catch {
      // If the server does not answer, the page that is open already says it.
    }
  }
}
