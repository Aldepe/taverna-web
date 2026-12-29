import { Location } from '@angular/common';
import { inject } from '@angular/core';

/** What one page tells the next one. It stays in the history of the browser, so it survives a reload. */
export interface Arrival {
  /** Where to go after signing in. */
  returnTo?: string;
  justSignedIn?: boolean;
  passwordChanged?: boolean;
}

export function arrival(): Arrival {
  return (inject(Location).getState() as Arrival | null) ?? {};
}
