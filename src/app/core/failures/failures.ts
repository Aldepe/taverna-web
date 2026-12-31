import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, inject, Injectable, Injector, signal } from '@angular/core';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { Api } from '../api/api';
import { tellFailure } from '../api/functions';
import { ConnectionLost, Refusal } from '../problems/problems';
import { Session } from '../session/session';

/** The longest that the server takes of each thing. */
const LONGEST = { doing: 200, message: 500, trace: 8000 };

/** A page that fails all the time says it a few times and stops. */
const MOST_IN_A_PAGE = 10;

/** The browser says this when something changes its size twice in a row. Nothing is wrong. */
const HARMLESS = 'ResizeObserver loop';

/** What fails in this page without anybody waiting for it. Whoever looks after Taverna gets to know it. */
@Injectable({ providedIn: 'root' })
export class Failures {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly told = new Set<string>();
  private readonly code = signal<string | undefined>(undefined);

  /** The one of the last failure, until somebody has read it. */
  readonly unread = this.code.asReadonly();

  read(): void {
    this.code.set(undefined);
  }

  async tell(error: unknown): Promise<void> {
    const { message, trace } = describe(error);
    if (isExpected(error) || message.includes(HARMLESS) || this.told.has(message)) {
      return;
    }
    if (this.told.size >= MOST_IN_A_PAGE || !this.session.account()) {
      return;
    }
    this.told.add(message);
    try {
      const body = {
        doing: routeOf(this.router.routerState.snapshot.root).slice(0, LONGEST.doing),
        message: message.slice(0, LONGEST.message),
        trace: trace.slice(0, LONGEST.trace),
      };
      this.code.set((await this.api.invoke(tellFailure, { body })).code);
    } catch {
      // The server does not answer either, and that is another problem that can already be seen.
    }
  }
}

/** The server already knows about these, or there is only a cut. */
const isExpected = (error: unknown): boolean =>
  error instanceof HttpErrorResponse || error instanceof Refusal || error instanceof ConnectionLost;

function describe(error: unknown): { message: string; trace: string } {
  return error instanceof Error
    ? { message: `${error.name}: ${error.message}`, trace: error.stack ?? '' }
    : { message: String(error), trace: '' };
}

/** The address with the names of its parts, and without what they were this time. */
function routeOf(route: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let at: ActivatedRouteSnapshot | null = route; at; at = at.firstChild) {
    if (at.routeConfig?.path) {
      parts.push(at.routeConfig.path);
    }
  }
  return parts.join('/');
}

/** It is created before anything else, so it looks for the rest when it needs it. */
@Injectable()
export class TellingErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);

  handleError(error: unknown): void {
    console.error(error);
    void this.injector.get(Failures).tell(error);
  }
}
