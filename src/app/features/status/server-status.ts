import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, resource } from '@angular/core';
import { Api } from '../../core/api/api';
import { getStatus } from '../../core/api/functions';
import { ProblemDetail, StatusResponse } from '../../core/api/models';

export type ServerState =
  | { kind: 'checking' }
  | { kind: 'working'; details: StatusResponse }
  | { kind: 'not-ready'; reason: string }
  | { kind: 'unreachable' };

/** Whether the server works. The page only has to show it. */
@Injectable({ providedIn: 'root' })
export class ServerStatus {
  private readonly api = inject(Api);
  private readonly answer = resource({ loader: () => this.api.invoke(getStatus) });

  readonly state = computed<ServerState>(() => {
    if (this.answer.isLoading()) {
      return { kind: 'checking' };
    }
    const error = this.answer.error();
    if (error) {
      return explain(error);
    }
    return this.answer.hasValue()
      ? { kind: 'working', details: this.answer.value() }
      : { kind: 'checking' };
  });

  check(): void {
    this.answer.reload();
  }
}

/** Only a 503 comes from the server itself. Anything else means that nobody answered. */
function explain(error: Error): ServerState {
  if (error instanceof HttpErrorResponse && error.status === 503) {
    const problem = error.error as ProblemDetail | null;
    return { kind: 'not-ready', reason: problem?.detail ?? '' };
  }
  return { kind: 'unreachable' };
}
