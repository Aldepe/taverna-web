import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/session/session';
import { KeeperPage } from './keeper/keeper-page';
import { ServerStatus } from './server-status';

@Component({
  selector: 'app-status-page',
  imports: [DatePipe, RouterLink, KeeperPage],
  templateUrl: './status-page.html',
  styles: `
    .deed {
      max-width: 34rem;
      margin: 1.2rem 0;
    }

    .source {
      max-width: 34rem;
      margin-bottom: 1.2rem;
      color: var(--soft);
      font-size: 1.05rem;
    }

    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.2rem 1.2rem;
      margin: 0.6rem 0 0;
    }

    dt {
      color: var(--soft);
    }

    dd {
      margin: 0;
      font-weight: 700;
    }
  `,
})
export class StatusPage {
  protected readonly server = inject(ServerStatus);
  private readonly session = inject(Session);
  protected readonly isKeeper = computed(() => !!this.session.account()?.keeper);

  constructor() {
    // This page also opens when the server does not answer, and then nobody knows who is asking.
    this.session.known().catch(() => undefined);
  }
}
