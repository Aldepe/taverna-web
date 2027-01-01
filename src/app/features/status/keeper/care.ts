import { inject, Injectable, OnDestroy, resource, signal } from '@angular/core';
import { Api } from '../../../core/api/api';
import {
  getStatusDetails,
  listCopies,
  listFailures,
  makeCopy,
  markFailuresAsSeen,
  recoverCampaign,
} from '../../../core/api/functions';
import { explain } from '../../../core/problems/problems';
import { Troubles } from '../../../core/status/troubles';
import { LogReader } from './log-reader';

/** How often the page looks again, while somebody is looking at it. */
const EVERY = 15_000;
/** And while a copy is being made. */
const SOON = 1_500;

/** Everything that whoever looks after Taverna sees. Each part is asked for on its own, so that one can fail alone. */
@Injectable()
export class Care implements OnDestroy {
  private readonly api = inject(Api);
  private readonly troubles = inject(Troubles);
  private readonly document = globalThis.document;

  readonly details = resource({ loader: () => this.api.invoke(getStatusDetails) });
  readonly copies = resource({ loader: () => this.api.invoke(listCopies) });
  readonly failures = resource({ loader: () => this.api.invoke(listFailures) });
  readonly log = new LogReader(this.api);

  /** Whether what the scripts are doing now is bringing back only one campaign. */
  readonly isRecovering = signal(false);
  /** Why something that they have asked for was not possible. */
  readonly problem = signal('');

  private readonly clock = setInterval(() => {
    if (!this.document.hidden) {
      this.lookAgain();
    }
  }, EVERY);
  private soon?: ReturnType<typeof setTimeout>;

  lookAgain(): void {
    this.details.reload();
    this.copies.reload();
    this.failures.reload();
    void this.log.lookAgain();
    void this.troubles.look();
  }

  async makeCopy(): Promise<void> {
    this.problem.set('');
    try {
      await this.api.invoke(makeCopy);
      this.follow();
    } catch (error) {
      this.problem.set(explain(error));
    }
  }

  async recover(copy: string, campaign: string): Promise<void> {
    await this.api.invoke(recoverCampaign, { copy, campaign });
    this.isRecovering.set(true);
    this.follow();
  }

  /** Until it has finished. */
  private follow(): void {
    this.soon = setTimeout(async () => {
      const now = await this.api.invoke(listCopies).catch(() => undefined);
      if (now) {
        this.copies.set(now);
      }
      if (!now || now.busy) {
        this.follow();
      } else {
        this.isRecovering.set(false);
        void this.troubles.look();
      }
    }, SOON);
  }

  async markFailuresAsSeen(): Promise<void> {
    this.problem.set('');
    try {
      await this.api.invoke(markFailuresAsSeen);
      this.failures.reload();
      void this.troubles.look();
    } catch (error) {
      this.problem.set(explain(error));
    }
  }

  ngOnDestroy(): void {
    clearInterval(this.clock);
    clearTimeout(this.soon);
  }
}
