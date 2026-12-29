import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ServerStatus } from './server-status';

@Component({
  selector: 'app-status-page',
  imports: [DatePipe, RouterLink],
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
}
