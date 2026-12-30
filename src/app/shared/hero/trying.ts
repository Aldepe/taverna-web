import { inject, Injectable, InjectionToken } from '@angular/core';
import { explain } from '../../core/problems/problems';

/** Where something short is told to whoever is here. Each page has its own place for it. */
export const SAY = new InjectionToken<(text: string) => void>('SAY');

/** Does something that the server can refuse, and then says why. */
@Injectable()
export class Trying {
  readonly say = inject(SAY);

  /** Whether it could be done. */
  async to(work: Promise<unknown>): Promise<boolean> {
    try {
      await work;
      return true;
    } catch (problem) {
      this.say(explain(problem));
      return false;
    }
  }
}
