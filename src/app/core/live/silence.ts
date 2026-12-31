import { HttpErrorResponse } from '@angular/common/http';

/** Who does not answer, as far as a browser can know. */
export type Silence = 'taverna' | 'connection' | 'unknown';

const AT_HOME = ['localhost', '127.0.0.1', '[::1]'];

/**
 * In the PC where Taverna runs there is no network that could fail. Through the tunnel, somebody answers that Taverna is
 * not there. When nobody says anything, it can be either of the two.
 */
export function whoIsSilent(error: unknown, isOnLine: boolean, host: string): Silence {
  if (AT_HOME.includes(host)) {
    return 'taverna';
  }
  if (!isOnLine) {
    return 'connection';
  }
  return error instanceof HttpErrorResponse && error.status >= 500 ? 'taverna' : 'unknown';
}
