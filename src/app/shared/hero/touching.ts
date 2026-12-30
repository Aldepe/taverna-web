import { Injectable, signal } from '@angular/core';
import { Figure, NumberView } from '../../core/api/models';

/** A number that somebody has touched to know more about it. */
export interface Touched {
  what: string;
  number: NumberView;
  /** The same number in the answers of the server, if it can be corrected by hand. */
  figure?: Figure;
  of?: string;
  /** How it is written: with its sign, in metres... */
  as?: (total: number) => string;
}

/**
 * What it means to touch a number. When somebody is playing, it is rolled. When they are changing the sheet, or if it is
 * not something to roll, it says everything that it comes from.
 */
@Injectable()
export class Touching {
  readonly isChanging = signal(false);
  readonly touched = signal<Touched | undefined>(undefined);

  touch(it: Touched, roll?: () => void): void {
    if (roll && !this.isChanging()) {
      roll();
    } else {
      this.touched.set(it);
    }
  }
}
