import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { Api } from '../../core/api/api';
import { closeOtherSessions, closeSession, listSessions } from '../../core/api/functions';
import { explain } from '../../core/problems/problems';
import { browserName } from './browser-name';

@Component({
  selector: 'app-open-sessions',
  imports: [DatePipe],
  templateUrl: './open-sessions.html',
  styles: `
    ul {
      margin: 0.8rem 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      min-height: 3.4rem;
      padding: 0.4rem 0;
      border-bottom: 1.5px solid var(--line);
      line-height: 1.25;
    }

    small {
      display: block;
      color: var(--soft);
      font-size: 1.1rem;
    }
  `,
})
export class OpenSessions {
  private readonly api = inject(Api);

  protected readonly browserName = browserName;
  protected readonly explain = explain;
  protected readonly problem = signal('');
  protected readonly sessions = resource({ loader: () => this.api.invoke(listSessions) });

  protected close(id: string): Promise<void> {
    return this.andLookAgain(() => this.api.invoke(closeSession, { id }));
  }

  protected closeOthers(): Promise<void> {
    return this.andLookAgain(() => this.api.invoke(closeOtherSessions));
  }

  private async andLookAgain(action: () => Promise<void>): Promise<void> {
    this.problem.set('');
    try {
      await action();
    } catch (error) {
      this.problem.set(explain(error));
    }
    this.sessions.reload();
  }
}
