import { Injectable, signal } from '@angular/core';
import { explain } from '../../core/problems/problems';

const LASTS = 6_000;

/** Something short to tell whoever is here, such as why something could not be done. */
@Injectable()
export class Notice {
  private readonly words = signal('');
  private gone?: ReturnType<typeof setTimeout>;
  readonly text = this.words.asReadonly();

  say(text: string): void {
    clearTimeout(this.gone);
    this.words.set(text);
    this.gone = setTimeout(() => this.words.set(''), LASTS);
  }

  /** Says whether it went well. If it did not, it also says why. */
  async try(work: Promise<unknown>): Promise<boolean> {
    try {
      await work;
      return true;
    } catch (problem) {
      this.say(explain(problem));
      return false;
    }
  }
}
